import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync as read } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { normalize, rank, score } from "../src/game.ts";
import { validate } from "../src/engine.ts";
import { sports, initial } from "../src/sports.ts";
import { feedQueue, publicTopic, watchClub } from "../src/sync.ts";
const uid = () => crypto.randomUUID();
test("Slow reads coalesce bursts, preserve the final commit and ignore the previous club", async () => {
  const seen = [],
    requests = [],
    errors = [];
  const queue = feedQueue(
    (signal) => new Promise((resolve) => requests.push({ signal, resolve })),
    (x) => seen.push(x),
    (e) => errors.push(e),
  );
  const first = queue.refresh();
  await Promise.resolve();
  const last = queue.refresh();
  for (let i = 0; i < 20; i++) queue.refresh();
  requests[0].resolve("earlier");
  await Promise.resolve();
  assert.equal(requests.length, 2);
  await first;
  requests[1].resolve("latest");
  await last;
  assert.deepEqual(seen, ["earlier", "latest"]);
  const obsolete = queue.refresh();
  await Promise.resolve();
  queue.stop();
  assert.equal(requests[2].signal.aborted, true);
  requests[2].resolve("other club");
  await obsolete;
  assert.equal(seen.at(-1), "latest");
  assert.deepEqual(errors, []);
});
test("Timeout releases the feed, a later retry succeeds", async () => {
  let stuck = true;
  const results = [];
  const q = feedQueue(
    (signal) =>
      stuck
        ? new Promise((_, reject) =>
            signal.addEventListener("abort", () => reject(Error())),
          )
        : Promise.resolve("ok"),
    (s) => results.push(s),
    (e) => results.push(e.message),
    10,
  );
  await q.refresh();
  stuck = false;
  await q.refresh();
  assert.match(results[0], /timed out/);
  assert.equal(results[1], "ok");
});
test("Reconnect catch-up, background wake, fallback polling and subscription cleanup", async (t) => {
  const win = (globalThis.window = new EventTarget()),
    doc = (globalThis.document = new EventTarget());
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value: true,
  });
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete navigator.onLine;
  });
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const callbacks = [],
    states = [],
    removed = [];
  let reads = 0,
    events = 0;
  const client = {
    channel(topic) {
      const channel = {
        topic,
        on(type, filter, fn) {
          Object.assign(channel, { type, filter, fn });
          return channel;
        },
        subscribe(cb) {
          callbacks.push({ channel, cb });
        },
      };
      return channel;
    },
    async removeChannel(ch) {
      removed.push(ch.topic);
    },
  };
  const dispose = watchClub(
    client,
    "club-a",
    "",
    async () => {
      reads++;
    },
    (v) => states.push(v),
    () => events++,
  );
  const { channel, cb } = callbacks[0];
  assert.equal(channel.filter.filter, "id=eq.club-a");
  assert.equal(channel.type, "postgres_changes");
  cb("SUBSCRIBED");
  assert.equal(reads, 1);
  channel.fn();
  assert.equal(reads, 2);
  assert.equal(events, 1);
  doc.hidden = true;
  win.dispatchEvent(new Event("focus"));
  assert.equal(reads, 2);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("pageshow"));
  assert.equal(reads, 4);
  cb("CHANNEL_ERROR");
  assert.equal(states.at(-1), "Polling");
  t.mock.timers.tick(3000);
  await new Promise((r) => setImmediate(r));
  assert.equal(reads, 5);
  assert.equal(callbacks.length, 2);
  assert.notEqual(callbacks[1].channel.topic, channel.topic);
  callbacks[1].cb("SUBSCRIBED");
  assert.equal(reads, 6);
  dispose();
  win.dispatchEvent(new Event("focus"));
  callbacks[1].channel.fn();
  t.mock.timers.tick(30000);
  assert.equal(reads, 6);
  assert.equal(removed.length, 2);
});
test("Editor commits update owner, viewer and public score, stats and rankings without manual reads", async (t) => {
  const db = await PGlite.create();
  t.after(() => db.close());
  const load = (f) => read(f, "utf8");
  await db.exec(
    load("src/local.ts").split("`")[1] +
      load("supabase/schema.sql") +
      "create role service_role;" +
      load("supabase/multi.sql"),
  );
  // Substitute PostgreSQL notifications for the hosted socket transport only.
  await db.exec(`create schema realtime;
 create function realtime.send(payload jsonb,event text,topic text,private boolean) returns void language sql as $$select pg_notify('shared',json_build_object('topic',topic,'event',event,'private',private,'payload',payload)::text)$$;
 create function test_event() returns trigger language plpgsql as $$begin perform pg_notify('members',new.id::text);return new;end$$;
 create trigger test_event after update on workspaces for each row execute function test_event();
 create or replace function auth.uid() returns uuid language sql as $$select current_setting('test.person')::uuid$$;`);
  await db.exec(load("supabase/public-sync.sql"));
  const editor = uid(),
    owner = uid(),
    viewer = uid(),
    stranger = uid(),
    a = uid(),
    b = uid(),
    pa = uid(),
    pb = uid();
  for (const id of [owner, editor, viewer, stranger])
    await db.query("insert into auth.users values($1,'test')", [id]);
  let club = null;
  const call = (person, op, p = {}, w = club) =>
    db.transaction(async (sql) => {
      await sql.query("select set_config('test.person',$1,true)", [person]);
      const fn = ["read", "public"].includes(op) ? "rally_feed" : "rally";
      return (
        await sql.query("select " + fn + "($1,$2,$3) v", [
          op,
          w,
          JSON.stringify(p),
        ])
      ).rows[0].v;
    });
  club = await call(owner, "create", { name: "Sync QA" });
  for (const [id, role] of [
    [editor, "editor"],
    [viewer, "viewer"],
  ]) {
    const invite = await call(owner, "invite", { role });
    await call(id, "join", { id: invite }, null);
  }
  for (const [id, name] of [
    [pa, "One"],
    [pb, "Two"],
  ])
    await call(owner, "player", { id, name });
  for (const [id, name, player] of [
    [a, "North", pa],
    [b, "South", pb],
  ])
    await call(owner, "team", { id, name, members: [player] });
  const settings = { name: "Sync QA", timezone: "Asia/Kolkata", public: true };
  await call(owner, "settings", settings);
  const token = (await call(owner, "read")).share,
    topic = await publicTopic(token);
  assert(!topic.includes(token));
  const clients = new Map(),
    feeds = [],
    errors = [];
  for (const actor of [owner, viewer, "public"]) {
    const q = feedQueue(
      async () =>
        normalize(
          await (actor === "public"
            ? call(stranger, "public", { id: token }, null)
            : call(actor, "read")),
        ),
      (c) => clients.set(actor, c),
      (err) => {
        clients.delete(actor);
        errors.push(err.message);
      },
    );
    feeds.push(q);
    await q.refresh();
  }
  const empty = [];
  await db.listen("members", (id) => {
    if (club === id) {
      void feeds[0].refresh();
      void feeds[1].refresh();
    }
  });
  await db.listen("shared", (p) => {
    const msg = JSON.parse(p);
    empty.push(msg.payload);
    if (msg.topic === topic && !msg.private && msg.event === "refresh")
      void feeds[2].refresh();
  });
  const match = {
    id: uid(),
    mutation: uid(),
    games: [[21, 14]],
    a,
    b,
    pa: [pa],
    pb: [pb],
    played: "2026-12-19T11:00Z",
    standard: true,
    best: false,
    format: "Singles",
  };
  await assert.rejects(call(viewer, "save", match));
  await assert.rejects(call(stranger, "read"));
  async function verify(count, champion, sc, played) {
    await new Promise((resolve) => setImmediate(resolve));
    // Queue barriers, never refresh manually: a missing notification must fail.
    for (let pass = 0; pass < 60; pass++) {
      if (
        [...clients.values()].every(
          (c) =>
            c.matches.length === count &&
            (!count || c.matches[0].winner === champion),
        )
      )
        break;
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    assert.equal(clients.size, 3);
    for (const [who, c] of clients) {
      assert.equal(c.matches.length, count, who);
      if (count) {
        assert.deepEqual(score(c.matches[0]), sc);
        assert.equal(c.matches[0].winner, champion);
        const teams = rank(c.teams, c.matches);
        assert.equal(teams[0].id, champion);
        assert.equal(teams[0].played, played);
        assert.equal(teams[0].wins, played);
        assert.equal(teams[0].streak, played);
        assert.equal(teams[0].rate, 100);
        const people = rank(c.players, c.matches, true);
        assert.equal(people[0].id, champion === a ? pa : pb);
        assert.equal(people[0].wins, played);
      }
      if (who === "public") {
        assert.equal(c.role, "viewer");
        assert(!c.members);
        assert(c.matches.every((m) => !m.creator));
      }
    }
  }
  await call(editor, "save", match);
  await verify(1, a, [21, 14], 1);
  await call(editor, "save", match);
  await verify(1, a, [21, 14], 1);
  await call(editor, "save", {
    ...match,
    mutation: uid(),
    games: [[18, 21]],
    updated_at: clients.get(viewer).matches[0].updated_at,
  });
  await verify(1, b, [18, 21], 1);
  const sheet = initial(sports.find((g) => g.id === "football"));
  sheet.entries.forEach((x, i) =>
    Object.assign(x, { id: [a, b][i], roster: [[pa], [pb]][i], score: i + 1 }),
  );
  const data = {
    sheet,
    id: uid(),
    mutation: uid(),
    revision: 0,
    played: "2026-12-19T13:00Z",
    duration: 0,
    notes: "",
    court: "",
  };
  const sport = (op, p) =>
    db.query("select rally_write($1,$2,$3,$4)", [
      editor,
      club,
      op,
      JSON.stringify(validate(op, p)),
    ]);
  await sport("saveSport", data);
  await verify(2, b, [1, 2], 2);
  await sport("archiveSport", { id: data.id, mutation: uid(), revision: 1 });
  await verify(1, b, [18, 21], 1);
  await call(editor, "archive", clients.get(owner).matches[0]);
  await verify(0);
  assert.deepEqual(errors, []);
  assert.equal(empty.length, 5);
  assert(empty.every((p) => Object.keys(p).length === 0));
  await call(owner, "settings", { ...settings, public: false });
  for (let i = 0; i < 50 && !errors.length; i++)
    await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(clients.has("public"), false);
  assert.match(errors[0], /disabled/);
  feeds.forEach((q) => q.stop());
});
