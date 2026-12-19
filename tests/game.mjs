import { valid, result, rank } from "../src/game.ts";
import test from "node:test";
import assert from "node:assert/strict";
test("standard endpoints in both orientations", () => {
  for (const [x, y] of [
    [21, 0],
    [21, 19],
    [22, 20],
    [29, 27],
    [30, 28],
    [30, 29],
  ]) {
    assert(valid([x, y]));
    assert(valid([y, x]));
  }
  for (const g of [
    [20, 19],
    [21, 20],
    [21, -1],
    [20, 20],
    [23, 19],
    [30, 27],
    [31, 29],
    [21, 1.1],
  ])
    assert(!valid(g));
});
test("best of three by games and no extra game", () => {
  assert.equal(
    result(
      [
        [21, 19],
        [0, 21],
        [22, 20],
      ],
      true,
      true,
    ),
    "a",
  );
  assert.equal(
    result(
      [
        [21, 19],
        [0, 21],
      ],
      true,
      true,
    ),
    undefined,
  );
  assert.equal(
    result(
      [
        [21, 19],
        [21, 18],
        [0, 21],
      ],
      true,
      true,
    ),
    undefined,
  );
  assert.equal(result([[5, 7]], false, false), "b");
});
test("individual wins only for participants and no point attribution", () => {
  const matches = ["a", "a", "b", "a"].map((winner, i) => ({
    a: "a",
    b: "b",
    games: [winner === "a" ? [21, 10] : [10, 21]],
    winner,
    people: i ? [{ player: "1", side: "a" }] : [],
  }));
  const [a] = rank([{ id: "b" }, { id: "a" }], matches);
  assert.deepEqual([a.wins, a.diff, a.streak, a.longest], [3, 22, 2, 2]);
  const [p] = rank([{ id: "1" }], matches, true);
  assert.deepEqual([p.wins, p.losses, p.pf, p.pa], [2, 1, 0, 0]);
});
import { commit } from "../src/submit.ts";
test("lost response preserves draft and retries the same mutation", async () => {
  const data = {
    id: "one",
    mutation: "try1",
    games: [[21, 16]],
    a: "a",
    b: "b",
  };
  let draft,
    clear = 0;
  const sent = new Set();
  const send = async (p) => {
    sent.add(p.mutation);
    if (!clear++) throw Error("offline");
  };
  const persist = (p) => (draft = p);
  const remove = () => (draft = null);
  await assert.rejects(commit(data, send, persist, remove));
  assert.equal(draft.id, "one");
  await commit(draft, send, persist, remove);
  assert.equal(draft, null);
  assert.equal(sent.size, 1);
});
