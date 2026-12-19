import { PGlite } from "@electric-sql/pglite";
import { readFileSync as read } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
const db = await PGlite.create();
const boot = read("src/local.ts", "utf8").split("`")[1];
await db.exec(boot + read("supabase/schema.sql", "utf8"));
let w = null;
const call = async (op, p = {}, id = w) =>
  (await db.query("select rally($1,$2,$3) v", [op, id, JSON.stringify(p)]))
    .rows[0].v;
const uuid = () => crypto.randomUUID();
const a = uuid(),
  b = uuid(),
  player = uuid();
const m = {
  mutation: uuid(),
  id: uuid(),
  a,
  b,
  pa: [player],
  pb: [],
  format: "Singles",
  played: "2026-12-12T10:00Z",
  games: [[21, 19]],
  best: false,
  standard: true,
};
test("club, rosters, match retry, dates, snapshots, permissions", async () => {
  w = await call("create", { name: "Court" });
  await call("player", { id: player, name: "One" });
  await call("team", { id: a, name: "A", members: [player] });
  const second = uuid();
  await call("team", {
    id: b,
    name: "B",
    members: [],
    roster: [{ id: second, name: "Partner", fresh: true }],
  });
  let club = await call("read");
  assert.deepEqual(club.teams.find((t) => t.id === b).members, [second]);
  await call("team", {
    id: b,
    name: "B",
    members: [second],
    roster: [{ id: second, name: "New name" }],
  });
  await call("team", { id: b, name: "B", members: [] });
  club = await call("read");
  assert.equal(club.players.find((t) => t.id === second).name, "New name");
  assert.deepEqual(club.teams.find((t) => t.id === b).members, []);
  await call("save", m);
  await call("save", m);
  assert.equal((await call("read")).matches.length, 1);
  for (const games of [
    [[21, 20]],
    [[31, 29]],
    [[22, 19]],
    [[20, 18]],
    [
      [21, 10],
      [21, 11],
      [21, 12],
    ],
  ])
    await assert.rejects(
      call("save", { ...m, id: uuid(), games, best: games.length > 1 }),
    );
  await call("save", {
    ...m,
    id: uuid(),
    best: true,
    games: [
      [21, 19],
      [0, 21],
      [30, 29],
    ],
  });
  await call("save", { ...m, id: uuid(), played: "2026-12-10T12:00Z" });
  let list = (await call("read")).matches;
  assert.equal(list.length, 3);
  assert.equal(list[0].winner, a);
  await call("team", { id: a, name: "New", archived: true });
  await call("save", {
    ...m,
    mutation: uuid(),
    updated_at: list[1].updated_at,
    games: [[19, 21]],
  });
  let saved = (await call("read")).matches[1];
  assert.equal(saved.an, "A");
  assert.equal(saved.winner, b);
  await assert.rejects(
    call("save", { ...m, mutation: uuid(), updated_at: list[1].updated_at }),
  );
  await assert.rejects(
    call("save", {
      ...m,
      mutation: uuid(),
      updated_at: saved.updated_at,
      pa: [player],
      pb: [player],
    }),
  );
  assert.equal((await call("read")).matches[1].winner, b);
  await call("archive", saved);
  assert.equal((await call("read")).matches.length, 2);
  await call("settings", {
    name: "Club",
    timezone: "Asia/Kolkata",
    public: true,
  });
  let id = (await call("read")).share;
  const invite = await call("invite", { role: "viewer" });
  const bad = await call("invite", { role: "editor" });
  await call("revoke", { id: bad });
  const privateClub = await call("create", { name: "Private" });
  const other = uuid();
  await db.exec(
    `insert into auth.users values('${other}','other');create or replace function auth.uid() returns uuid language sql as $$select '${other}'::uuid$$;set role anon;`,
  );
  await assert.rejects(call("read"));
  await assert.rejects(db.query("select * from players"));
  let pub = await call("public", { id });
  assert.equal(pub.members, null);
  assert.equal(pub.matches[0].creator, null);
  await db.exec("set role authenticated");
  await assert.rejects(call("join", { id: bad }));
  await call("join", { id: invite });
  await assert.rejects(call("archive", list[0]));
  await db.exec(
    "reset role;update workspace_members set role='editor' where role='viewer';set role authenticated",
  );
  await assert.rejects(call("read", {}, privateClub));
  await assert.rejects(call("save", { ...m, id: uuid() }, privateClub));
  await assert.rejects(call("team", { id: a, name: "oops" }));
  await call("archive", list[0]);
  assert.equal((await call("read")).matches.length, 1);
  await db.exec("reset role;update workspaces set share=null;set role anon");
  await assert.rejects(call("public", { id }));
});
test.after(() => db.close());
