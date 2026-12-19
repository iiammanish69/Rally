import test from "node:test";
import assert from "node:assert/strict";
import {
  sports,
  series,
  initial,
  entry,
  period,
  customSport,
} from "../src/sports.ts";
import { evaluate, validate, bowling, tennis } from "../src/engine.ts";
import { rank, normalize, gameOf, result } from "../src/game.ts";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync as read } from "node:fs";
const uuid = () => crypto.randomUUID(),
  teams = [uuid(), uuid()],
  players = [uuid(), uuid(), uuid()],
  owner = "00000000-0000-4000-8000-000000000001";
const sport = (id) => sports.find((s) => s.id === id);
const make = (g) => {
  const d = initial(g);
  d.entries.forEach(
    (x, i) => (x.id = (d.mode === "Teams" ? teams : players)[i]),
  );
  return d;
};
const payload = (d) => ({
  id: uuid(),
  revision: 0,
  mutation: uuid(),
  played: new Date().toISOString(),
  notes: "",
  court: "",
  duration: 0,
  sheet: d,
});
const db = await PGlite.create();
test.after(() => db.close());
await db.exec(
  read("src/local.ts", "utf8").split("`")[1] +
    read("supabase/schema.sql", "utf8") +
    "create role service_role;" +
    read("supabase/multi.sql", "utf8"),
);
const call = async (query, args = []) =>
  (await db.query("select " + query + " v", args)).rows[0].v;
const legacy = (op, p, w = null) =>
  call("rally($1,$2,$3)", [op, w, JSON.stringify(p)]);
const club = await legacy("create", { name: "Test" });
for (const id of players) await legacy("player", { id, name: id }, club);
for (const [i, id] of teams.entries())
  await legacy("team", { id, name: "Side " + i, members: [players[i]] }, club);
const write = (op, p, w = club, actor = owner) =>
  call("rally_write($1,$2,$3,$4)", [
    actor,
    w,
    op,
    JSON.stringify(validate(op, p)),
  ]);
const feed = async (w = club) =>
  normalize(await call("rally_feed('read',$1,'{}')", [w]));
test("50 distinct built-in games", () =>
  assert.equal(new Set(sports.map((g) => g.id)).size, 50));
for (const g of sports)
  test(g.name + " · detailed winner and PostgreSQL round trip", async () => {
    const k = g.kind,
      d = make(g),
      r = d.periods[0];
    if (k === "badminton") {
      const m = {
        id: uuid(),
        mutation: uuid(),
        a: teams[0],
        b: teams[1],
        pa: [],
        pb: [],
        format: "Singles",
        played: new Date().toISOString(),
        games: [[21, 18]],
        best: false,
        standard: true,
      };
      assert.equal(result(m.games, false, true), "a");
      await legacy("save", m, club);
      assert.equal(
        gameOf((await feed()).matches.find((t) => t.id === m.id)),
        "badminton",
      );
      return;
    }
    d.entries[0].score =
      series(g) || k === "darts" ? Math.ceil(g.best / 2) : g.target || 1;
    d.entries[1].out = true;
    d.manual = 0;
    if (k === "cricket") {
      r.values[0] = [32, 1, 3, d.overs * 6];
      r.values[1][3] = d.overs * 6;
    }
    assert.equal(evaluate(g, d).winner, 0);
    d.quick = false;
    r.values[0][0] = g.target || 1;
    if (k === "battle") {
      r.values[0] = [2, 1];
      r.values[1] = [1, 2];
    }
    if (k === "maps") r.label = "Arena";
    if (k === "tic") r.decider = 0;
    if (k === "bowling")
      d.actions = [
        ...Array(12).fill({ side: 0, value: 10 }),
        ...Array(20).fill({ side: 1, value: 0 }),
      ];
    if (k === "darts")
      d.actions = [180, 0, 180, 0, 141].map((value, i) => ({
        value,
        side: i % 2,
        double: i === 4,
      }));
    if (series(g))
      while (d.periods.length < Math.ceil(g.best / 2))
        d.periods.push(structuredClone(r));
    const m = payload(d);
    assert.equal(evaluate(g, d).winner, 0);
    await write("saveSport", m);
    const saved = (await feed()).matches.find((x) => x.id === m.id);
    assert.equal(saved.winner, d.entries[0].id);
    assert.deepEqual(saved.x.sheet, d);
    d.entries[1].id = d.entries[0].id;
    assert.throws(() => evaluate(g, d));
  });
test("extra time, shootouts, draws, overtime and cricket rates", () => {
  const g = sport("football"),
    d = make(g);
  d.quick = false;
  assert.equal(evaluate(g, d).winner, -1);
  d.periods[1].extra = [1, 1];
  d.periods[1].tie = [4, 5];
  assert.equal(evaluate(g, d).winner, 1);
  d.periods[0].values[0][0] = 1;
  assert.throws(() => evaluate(g, d));
  const b = sport("basketball"),
    s = make(b);
  s.quick = false;
  s.periods.push(period(b, 2));
  s.periods[4].values[1] = [2, 3, 4];
  assert.deepEqual(evaluate(b, s).scores, [0, 20]);
  s.periods[0].values[1][0] = 1;
  assert.throws(() => evaluate(b, s));
  const c = sport("cricket"),
    a = make(c);
  a.quick = false;
  a.overs = 10;
  a.periods[0].values = [
    [60, 5, 2, 60],
    [65, 1, 3, 58],
  ];
  assert.equal(evaluate(c, a).summary, "7 wickets");
  assert.match(evaluate(c, a).lines[0], /RR 6.50/);
  a.periods[0].values[1][3] = 121;
  assert.throws(() => evaluate(c, a));
});
test("deuce, tie-break, cap, bust, spares and strikes", () => {
  const d = make(sport("lawn-tennis"));
  const points = [0, 1, 0, 1, 0, 1].map((side) => ({ side, value: 1 }));
  assert.match(tennis(points, d).lines[0], /Deuce/);
  assert.match(tennis([...points, { side: 0 }], d).lines[0], /Advantage 1/);
  const rally = Array.from({ length: 12 }, (_, i) =>
    Array(4).fill({ side: i % 2 }),
  ).flat();
  assert.equal(
    tennis([...rally, ...Array(7).fill({ side: 1 })], d).scores[1],
    1,
  );
  assert.equal(bowling(Array(21).fill(5), true).total, 150);
  assert.equal(bowling(Array(12).fill(10), true).total, 300);
  assert.throws(() => bowling([9, 3], true));
  const g = sport("darts"),
    a = make(g);
  a.quick = false;
  a.format = "301";
  a.actions = [180, 0, 121, 0, 121].map((value, i) => ({
    side: i % 2,
    value,
    double: i === 4,
  }));
  assert.match(evaluate(g, a).lines[0], /Bust/);
  const t = sport("table-tennis"),
    s = make(t);
  s.quick = false;
  s.best = 1;
  s.periods[0].values = [[12], [11]];
  assert.throws(() => evaluate(t, s));
  s.periods[0].values = [[13], [11]];
  assert.equal(evaluate(t, s).winner, 0);
});
test("multi-party rules, player stats, archived definitions and stale edits", async () => {
  const c = {
    name: "Sprint",
    id: uuid(),
    mode: "Players",
    size: 1,
    count: 3,
    rule: "Lowest",
    minutes: 0,
    rounds: 1,
    target: 0,
    best: 1,
    draw: false,
    archived: false,
    notes: "",
    steps: "1,3",
    revision: 0,
  };
  const custom = () =>
    write("custom", {
      id: c.id,
      custom: c,
      mutation: uuid(),
      revision: c.revision,
    });
  await custom();
  c.revision++;
  const g = customSport(c),
    d = make(g);
  d.entries.forEach((x, i) => (x.score = 3 - i));
  const m = { ...payload(d), custom: structuredClone(c) };
  await write("saveSport", m);
  await write("saveSport", m);
  const list = (await feed()).matches.filter((x) => x.id === m.id);
  assert.equal(list.length, 1);
  assert.equal(
    rank(
      players.map((id) => ({ id })),
      list,
      true,
    )[0].id,
    players[2],
  );
  c.name = "Changed";
  c.archived = true;
  await custom();
  assert.equal(
    (await feed()).matches.find((t) => t.id === m.id).x.custom.name,
    "Sprint",
  );
  await assert.rejects(
    write("saveSport", { ...m, id: uuid(), mutation: uuid() }),
  );
  const edit = { ...m, revision: 1, mutation: uuid() };
  d.entries[2].score = 10;
  await write("saveSport", edit);
  await assert.rejects(write("saveSport", { ...edit, mutation: uuid() }));
  await write("archiveSport", { id: m.id, mutation: uuid(), revision: 2 });
  assert.ok(!(await feed()).matches.some((x) => x.id === m.id));
  const party = sport("uno"),
    s = make(party);
  s.entries.push({ ...entry(), id: players[2] });
  s.periods = [period(party, 3)];
  s.rule = "Position";
  s.entries.forEach((x, i) => (x.place = 3 - i));
  assert.equal(evaluate(party, s).winner, 2);
});
test("viewer isolation, public redaction, editor, historical rosters, retries, direct RPC restriction", async () => {
  const d = make(sport("football"));
  d.entries[0].roster = [players[0]];
  const m = payload(d),
    other = await legacy("create", { name: "Other" }),
    editor = uuid();
  await assert.rejects(write("saveSport", m, other));
  await db.query("insert into auth.users values($1,'Test')", [editor]);
  await db.query("insert into profiles(id) values($1)", [editor]);
  await db.query(
    "insert into workspace_members(workspace,person,role) values($1,$2,'viewer')",
    [club, editor],
  );
  await assert.rejects(write("saveSport", m, club, editor));
  await db.query("update workspace_members set role='editor' where person=$1", [
    editor,
  ]);
  await write("saveSport", m, club, editor);
  await legacy("team", { id: teams[0], name: "Changed", members: [] }, club);
  await write(
    "saveSport",
    { ...m, revision: 1, mutation: uuid() },
    club,
    editor,
  );
  const saved = (await feed()).matches.find((x) => x.id === m.id);
  assert.equal(saved.an, "Side 0");
  assert.equal(saved.x.sides[0].roster[0].id, players[0]);
  assert.equal(rank([{ id: teams[0] }], [saved])[0].draws, 1);
  await legacy(
    "settings",
    { name: "Test", timezone: "Asia/Kolkata", public: true },
    club,
  );
  const share = (await feed()).share;
  await db.exec("set role anon");
  const pub = await call("rally_feed('public',null,$1)", [
    JSON.stringify({ id: share }),
  ]);
  assert.equal(pub.members, null);
  assert.ok(pub.results.every((x) => !x.creator));
  await assert.rejects(db.query("select * from rally_results"));
  await assert.rejects(write("saveSport", m));
  await db.exec("reset role");
});
test("CS2 overtime blocks, Valorant win by two, overtime goals and crown limits", () => {
  for (const [id, a, b, valid] of [
    ["cs2", 16, 12, true],
    ["cs2", 14, 12, false],
    ["valorant", 14, 12, true],
    ["valorant", 15, 12, false],
    ["rocket-league", 3, 1, false],
    ["clash-royale", 4, 1, false],
  ]) {
    const g = sport(id),
      d = make(g);
    d.quick = false;
    d.best = 1;
    d.periods[0].values = [[a], [b]];
    d.periods[0].label = "A";
    d.periods[0].overtime = true;
    if (valid) assert.equal(evaluate(g, d).winner, 0);
    else assert.throws(() => evaluate(g, d));
  }
});
test("winner modes, disqualified leaders, rejected duplicates and invalid custom increments", () => {
  const g = sport("uno"),
    d = make(g);
  d.entries[0].score = 30;
  d.entries[0].out = true;
  assert.equal(evaluate(g, d).winner, 1);
  const def = {
    id: uuid(),
    name: "Local",
    mode: "Players",
    count: 2,
    size: 2,
    rounds: 1,
    minutes: 0,
    target: 0,
    best: 1,
    rule: "Manual",
    draw: true,
    steps: "1,2",
    notes: "",
    archived: false,
    revision: 1,
  };
  const custom = customSport(def),
    s = make(custom);
  s.manual = 1;
  assert.equal(evaluate(custom, s).winner, 1);
  s.manual = -1;
  assert.equal(evaluate(custom, s).winner, -1);
  assert.throws(() => validate("custom", { custom: { ...def, steps: "-1" } }));
  const f = sport("football"),
    m = make(f);
  for (const x of m.entries) x.roster = [players[0]];
  assert.throws(() => evaluate(f, m));
});
