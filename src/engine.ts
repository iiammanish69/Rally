import { series, unit } from "./sports.ts";
import {
  checkCustom,
  customSport,
  sports,
  type Sport,
  type Sheet,
  type Custom,
  type Action,
} from "./sports.ts";
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
const int = (x: number, max = 1000000, min = 0) =>
  Number.isInteger(x) && x >= min && x <= max;
const sum = (s: number[]) => s.reduce((a, b) => a + b, 0);
const high = (s: number[]) => Math.max(...s);
const lead = (s: number[], low = false) => {
  const best = low ? Math.min(...s) : high(s);
  return s.indexOf(best) === s.lastIndexOf(best) ? s.indexOf(best) : -1;
};
export function bowling(rolls: number[], final: boolean) {
  let i = 0,
    total = 0;
  const frames: string[] = [];
  for (let f = 1; f <= 10; f++) {
    const a = rolls[i],
      b = rolls[i + 1],
      c = rolls[i + 2];
    if (a === undefined) break;
    check(
      a <= 10 && (!(a < 10 && b !== undefined) || a + b <= 10),
      "More pins than available.",
    );
    const strike = a === 10,
      spare = !strike && a + b === 10;
    if (f === 10 && strike && b < 10 && c !== undefined)
      check(b + c <= 10, "Check bonus rolls.");
    const used = f === 10 && (strike || spare) ? 3 : strike ? 1 : 2;
    frames.push(
      (strike ? "X" : a + " / " + (spare ? "spare" : (b ?? "…"))) +
        (used === 3 ? " · " + rolls.slice(i + (strike ? 1 : 2)).join(" ") : ""),
    );
    if (strike || spare) {
      if (c !== undefined) total += a + b + c;
    } else total += a + (b || 0);
    i += used;
  }
  check(
    rolls.length <= i &&
      (!final || (frames.length === 10 && i === rolls.length)),
    "Enter exactly ten frames including bonus balls.",
  );
  return { total, frames };
}
export function tennis(actions: Action[], d: Sheet) {
  let games = [0, 0],
    points = [0, 0];
  const scores = [0, 0],
    lines: string[] = [];
  const tie = () => d.tiebreak && games.every((x) => x === d.target);
  for (const { side: i } of actions) {
    check(high(scores) <= d.best / 2, "Series already complete.");
    const tb = tie();
    if (++points[i] < (tb ? 7 : 4) || points[i] - points[1 - i] < 2) continue;
    points = [0, 0];
    if (++games[i] >= d.target && (games[i] - games[1 - i] >= 2 || tb)) {
      scores[i]++;
      lines.push("Set " + sum(scores) + " · " + games.join("–"));
      games = [0, 0];
    }
  }
  const display = tie()
    ? "Tie-break " + points.join("–")
    : Math.min(...points) >= 3
      ? lead(points) < 0
        ? "Deuce"
        : "Advantage " + (lead(points) + 1)
      : points.map((x) => [0, 15, 30, 40][x]).join("–");
  if (high(scores) < d.best / 2)
    lines.push("Games " + games.join("–") + " · " + display);
  return { scores, lines };
}
const possibleDart = (x: number) =>
  int(x, 20) ||
  x === 25 ||
  x === 50 ||
  (x <= 40 && x % 2 === 0) ||
  (x <= 60 && x % 3 === 0);
export function darts(d: Sheet) {
  const start = Number(d.format),
    scores = [0, 0],
    lines: string[] = [];
  let left = [start, start],
    legs = [0, 0],
    turn = 0;
  for (const { side: i, value: v, double } of d.actions) {
    check(
      high(scores) <= d.best / 2 &&
        i === turn &&
        v <= 180 &&
        ![179, 178, 176, 175, 173, 172, 169, 166, 163].includes(v),
      "Invalid visit or turn.",
    );
    const rem = left[i] - v;
    if (double) {
      let valid = false;
      for (let x = 0; x <= 60; x++)
        for (let y = 0; y <= 60; y++) {
          const z = v - x - y;
          if (
            possibleDart(x) &&
            possibleDart(y) &&
            (z === 50 || (int(z, 40, 2) && z % 2 === 0))
          )
            valid = true;
        }
      check(valid && rem === 0, "Impossible double checkout.");
    }
    if (rem < 2 && !double) lines.push("Bust · " + (i + 1));
    else left[i] = rem;
    turn = 1 - turn;
    if (!left[i]) {
      lines.push("Leg · " + (i + 1) + " checked out on " + v);
      left = [start, start];
      if (++legs[i] === d.legs) {
        scores[i]++;
        legs = [0, 0];
      }
    }
  }
  if (high(scores) < d.best / 2)
    lines.push(
      "Legs " +
        legs.join("–") +
        " · Left " +
        left.join("–") +
        " · Turn " +
        (turn + 1),
    );
  return { scores, lines, turn };
}
export function evaluate(g: Sport, d: Sheet, final = true) {
  const k = g.kind,
    e = d.entries,
    n = e.length,
    p = d.periods,
    lines: string[] = [],
    a = e.map((x) => x.score);
  const done = (ok: unknown, msg: string) => {
    if (final) check(ok, msg);
  };
  check(
    Array.isArray(e) &&
      Array.isArray(p) &&
      Array.isArray(d.actions) &&
      d.playerStats &&
      typeof d.playerStats === "object" &&
      !Array.isArray(d.playerStats),
    "Invalid sheet.",
  );
  check(
    d.version === 1 && d.sport === g.id && k !== "badminton",
    "Unknown rules.",
  );
  check(
    ["Teams", "Players"].includes(d.mode) &&
      (!g.formats.length || g.formats.includes(d.format)),
    "Invalid mode or format.",
  );
  check(
    int(n, g.multi ? 100 : 2, 2) &&
      (!g.custom ||
        (n === g.custom.count &&
          d.mode === g.mode &&
          d.rule === g.custom.rule &&
          d.best === g.best &&
          d.target === g.target)),
    "Check participant count and game settings.",
  );
  check(
    [d.byTwo, d.quick, d.pointMode, d.tiebreak].every(
      (x) => typeof x === "boolean",
    ) &&
      [d.format, d.control, d.rules, d.placement, d.reason].every(
        (x) => typeof x === "string" && x.length <= 2000,
      ),
    "Invalid settings.",
  );
  check(
    int(d.best, 99, 1) &&
      d.best % 2 === 1 &&
      int(d.target) &&
      int(d.minutes, 1440) &&
      int(d.moves) &&
      int(d.legs, 99, 1) &&
      int(d.kill, 10000) &&
      int(d.overs, 1000, 1) &&
      int(d.balls, 100, 1) &&
      int(d.wickets, 100, 1),
    "Check limits. Best of must be odd.",
  );
  if (k === "sets" || k === "target" || k === "tennis" || k === "carrom")
    check(d.target >= 2, "Choose a target of at least two.");
  if (k === "battle")
    check(
      d.mode === (d.format === "Solo" ? "Players" : "Teams"),
      "Choose players for solo or teams for duo and squad.",
    );
  if (k === "maps")
    check([1, 3, 5].includes(d.best), "Choose one, three or five maps.");
  const ids = new Set<string>(),
    players = new Set<string>();
  for (const x of e) {
    check(
      typeof x.id === "string" &&
        int(x.score) &&
        int(x.place, 100) &&
        typeof x.out === "boolean" &&
        typeof x.label === "string" &&
        x.label.length <= 500 &&
        Array.isArray(x.roster) &&
        x.roster.length <= 100,
      "Invalid participant or score.",
    );
    done(x.id && !ids.has(x.id), "Select different competitors.");
    ids.add(x.id);
    if (d.mode === "Players") check(!x.roster.length, "Unexpected roster.");
    else {
      const max =
        g.custom?.size ??
        (
          { Singles: 1, Doubles: 2, Solo: 1, Duo: 2, Squad: 4 } as Record<
            string,
            number
          >
        )[d.format] ??
        100;
      check(
        x.roster.length <= max,
        "Select up to " + max + " players per side.",
      );
    }
    for (const id of d.mode === "Players" ? [x.id] : x.roster) {
      done(!players.has(id), "A player can only play once.");
      players.add(id);
    }
  }
  for (const [id, stats] of Object.entries(d.playerStats))
    check(
      players.has(id) &&
        Array.isArray(stats) &&
        stats.length === 3 &&
        stats.every((v) => int(v)),
      "Invalid player statistics.",
    );
  check(
    int(p.length, 100, 1) &&
      d.actions.length <= 10000 &&
      d.actions.every(
        (x) =>
          int(x.side, n - 1) &&
          int(x.value) &&
          [undefined, true, false].includes(x.double),
      ),
    "Invalid scoring actions.",
  );
  for (const r of p) {
    check(
      typeof r.label === "string" &&
        r.label.length <= 100 &&
        typeof r.overtime === "boolean" &&
        int(r.decider, n - 1, -1) &&
        r.values.length === n &&
        r.values.every(
          (v) => v.length === g.fields.length && v.every((x) => int(x)),
        ) &&
        [r.extra, r.tie].every((v) => v.length === n && v.every((x) => int(x))),
      "Use whole non-negative scores.",
    );
  }
  let scores = a,
    winner = -2,
    summary = "";
  const goal = Math.floor(d.best / 2) + 1;
  const best = series(g) || k === "darts";
  const rule =
    k === "custom" || k === "party" || k === "survival" ? d.rule : "Highest";
  if (k === "battle") check(p.length === 1, "One placement table per match.");
  if (k === "survival")
    check(rule === "Elimination", "Last player standing wins.");
  if (k === "party")
    check(
      ["Highest", "Lowest", "Position", "Elimination"].includes(rule),
      "Choose a winner rule.",
    );
  if (k === "chess") {
    const draw = [
      "Stalemate",
      "Agreement",
      "Repetition",
      "Insufficient material",
    ].includes(d.reason);
    check(
      draw || ["Checkmate", "Resignation", "Timeout"].includes(d.reason),
      "Choose an ending.",
    );
    winner = draw ? -1 : d.manual;
    done(draw || winner === 0 || winner === 1, "Choose white or black.");
    scores = e.map((_, i) => (draw ? 0.5 : Number(i === winner)));
    summary = d.reason;
    lines.push(
      [d.control, d.moves ? d.moves + " moves" : ""]
        .filter(Boolean)
        .join(" · "),
    );
  } else if (k === "cricket") {
    check(p.length === 1, "Enter two innings.");
    const r = p[0].values;
    scores = r.map((v) => v[0] + v[1]);
    r.forEach((v, i) => {
      check(
        v[2] <= d.wickets && v[3] <= d.overs * d.balls,
        "Wickets or deliveries exceed the limit.",
      );
      lines.push(
        "Innings " +
          (i + 1) +
          " · " +
          scores[i] +
          "/" +
          v[2] +
          (d.quick
            ? ""
            : " · " +
              Math.floor(v[3] / d.balls) +
              "." +
              (v[3] % d.balls) +
              " overs · RR " +
              (v[3] ? ((scores[i] * d.balls) / v[3]).toFixed(2) : "—")),
      );
    });
    done(
      r.some((v) => v.some(Boolean)),
      "Enter the innings scores.",
    );
    if (!d.quick) {
      r.forEach((v, i) =>
        done(
          v[2] === d.wickets ||
            v[3] === d.overs * d.balls ||
            (i === 1 && scores[1] > scores[0]) ||
            d.rules.trim(),
          "Innings incomplete. Finish the overs, choose quick result or note an early finish in local rules.",
        ),
      );
    }
    const need = Math.max(0, scores[0] + 1 - scores[1]),
      left = d.overs * d.balls - r[1][3];
    lines.push(
      "Target " +
        (scores[0] + 1) +
        (d.quick
          ? ""
          : " · Need " +
            need +
            " from " +
            left +
            " · Required RR " +
            (left ? ((need * d.balls) / left).toFixed(2) : "—")),
    );
    check(
      need > 0 || r[1][2] < d.wickets,
      "Chase cannot finish all out after reaching target.",
    );
    summary =
      need === 0
        ? d.wickets - r[1][2] + " wickets"
        : scores[0] === scores[1]
          ? "Tie"
          : need - 1 + " runs";
  } else if (!d.quick && k === "bowling") {
    scores = e.map((_, i) => {
      const b = bowling(
        d.actions.filter((r) => r.side === i).map((r) => r.value),
        final,
      );
      lines.push("Lane " + (i + 1) + " · " + b.frames.join(" | "));
      return b.total;
    });
  } else if (!d.quick && ((k === "tennis" && d.pointMode) || k === "darts")) {
    const res = k === "darts" ? darts(d) : tennis(d.actions, d);
    scores = res.scores;
    lines.push(...res.lines);
  } else if (!d.quick && k === "battle") {
    check(
      /^\d+(,\s*\d+)*$/.test(d.placement),
      "Enter placement points separated by commas.",
    );
    const table = d.placement.split(",").map(Number);
    check(
      table.every((x) => int(x)),
      "Invalid placement points.",
    );
    const places = p[0].values.map((v) => v[1]);
    done(
      !places.includes(0) && new Set(places).size === n,
      "Enter distinct placements from 1.",
    );
    scores = p[0].values.map(([kills, place], i) => {
      const bonus = table[place - 1] || 0;
      lines.push(
        "Side " +
          (i + 1) +
          " · " +
          kills +
          " kills × " +
          d.kill +
          " + " +
          bonus +
          " placement",
      );
      return kills * d.kill + bonus;
    });
    const first = scores.reduce(
      (a, b, i) =>
        b > scores[a] || (b === scores[a] && places[i] < places[a]) ? i : a,
      0,
    );
    winner = first;
  } else if (!d.quick && k === "tic") {
    scores = e.map(() => 0);
    for (const r of p) if (r.decider >= 0) scores[r.decider]++;
    lines.push(p.filter((r) => r.decider < 0).length + " draws");
  } else if (!d.quick && k !== "survival") {
    scores = e.map(() => 0);
    if (["football", "handball", "kabaddi", "rugby", "target"].includes(k))
      check(p.length === g.rounds, "Check periods.");
    if (["basket", "baseball"].includes(k))
      check(p.length >= g.rounds, "Incomplete regulation.");
    if (k === "custom" && !best) check(p.length === g.rounds, "Check rounds.");
    for (const [j, r] of p.entries()) {
      if ((k === "basket" || k === "baseball") && j >= g.rounds)
        check(lead(scores) < 0, "Extra period requires a tie.");
      const v = r.values.map(([x, y, z, t]) => {
        if (k === "basket") return x + 2 * y + 3 * z;
        if (k === "rugby") {
          check(y <= x, "Conversions exceed tries.");
          return x * 5 + y * 2 + z * 3 + t * 3;
        }
        if (k === "kabaddi") return x + y + z + t;
        if (k === "handball") return x + y;
        if (k === "baseball") check(y <= 3, "At most three outs.");
        if (k === "carrom") check(y <= 1, "One queen per board.");
        return x;
      });
      const h = high(v),
        l = Math.min(...v),
        gap = h - l;
      if (best) {
        check(high(scores) < goal && j < d.best, "Series already decided.");
        const point = k === "sets",
          ten = k === "tennis",
          maps = k === "maps";
        const target =
          point &&
          ["volleyball", "throwball"].includes(g.id) &&
          j === d.best - 1 &&
          d.best > 1
            ? Math.min(15, d.target)
            : maps
              ? 13
              : d.target;
        const tb = ten && d.tiebreak && h === target + 1 && l === target;
        if (point || ten || maps) {
          const two = ten || maps || d.byTwo,
            csOT = maps && g.id === "cs2" && h > 13;
          done(
            csOT
              ? h >= 16 && (h - 16) % 3 === 0 && gap >= 2 && gap <= 4
              : tb ||
                  (h >= target &&
                    gap >= (two ? 2 : 1) &&
                    (h === target || (two && gap === 2)) &&
                    (!ten || !d.tiebreak || h <= target + 1)),
            "Invalid " + g.period.toLowerCase() + " " + (j + 1) + " finish.",
          );
          if (ten && sum(r.tie))
            done(tb, "Tie-break points require a tie-break set.");
          if (tb && sum(r.tie))
            done(
              high(r.tie) >= 7 &&
                lead(v) === lead(r.tie) &&
                Math.abs(r.tie[0] - r.tie[1]) >= 2 &&
                (high(r.tie) === 7 || Math.abs(r.tie[0] - r.tie[1]) === 2),
              "Check tie-break points.",
            );
          if (maps) done(r.label.trim(), "Enter the map name.");
        }
        if (g.id === "rocket-league" && r.overtime)
          done(gap === 1, "Overtime ends on the first goal.");
        if (g.id === "clash-royale") check(h <= 3, "Maximum three crowns.");
        if (g.id === "arm-wrestling") check(h <= 1, "One win per round.");
        if (g.custom?.target) done(h >= g.target, "Target not reached.");
        const decider =
          g.id === "pool" && r.decider >= 0
            ? r.decider
            : lead(v, rule === "Lowest");
        done(decider >= 0, "Finish each " + g.period.toLowerCase() + ".");
        if (decider >= 0) scores[decider]++;
      } else {
        if (k === "carrom")
          check(
            high(scores) < d.target &&
              sum(r.values.map((v) => v[1])) <= 1 &&
              v.filter(Boolean).length <= 1,
            "Invalid carrom board.",
          );
        v.forEach((x, i) => (scores[i] += x));
      }
      lines.push(
        (r.label || g.period + " " + (j + 1)) +
          " · " +
          v.join("–") +
          (r.overtime || (k === "maps" && h > 13) ? " · OT" : ""),
      );
    }
    if (k === "football" || k === "handball") {
      const r = p[1];
      if (sum(r.extra)) {
        check(lead(scores) < 0, "Extra time requires a tie.");
        scores = scores.map((x, i) => x + r.extra[i]);
        lines.push("Extra time · " + r.extra.join("–"));
      }
      if (sum(r.tie)) {
        check(lead(scores) < 0, "Shootout requires a tie.");
        winner = lead(r.tie);
        done(winner >= 0, "Finish the shootout.");
        summary = "Penalties " + r.tie.join("–");
      }
    }
  }
  if (best)
    done(
      high(scores) === goal && Math.min(...scores) < goal,
      "First to " + goal + " " + unit(g).toLowerCase() + " wins.",
    );
  if (k === "bowling") check(high(scores) <= 300, "Maximum 300 pins.");
  if (k === "party" && rule !== "Position") {
    const positions = e.map((x) => x.place).filter(Boolean);
    done(
      positions.every((v) => v <= n) &&
        positions.length === new Set(positions).size,
      "Check finishing positions.",
    );
  }
  if (
    k === "party" &&
    rule !== "Elimination" &&
    rule !== "Position" &&
    e.some((x) => x.out)
  ) {
    const active = e.map((v, i) => (v.out ? -1 : i)).filter((i) => i >= 0);
    done(active.length > 0, "Leave at least one player in.");
    winner =
      active[
        lead(
          active.map((i) => scores[i]),
          rule === "Lowest",
        )
      ] ?? -1;
  }
  if (k === "target")
    done(high(scores) === d.target, "Finish at " + d.target + " goals.");
  if (k === "carrom" || (k === "custom" && d.target && !best))
    done(high(scores) >= d.target, "Target not reached.");
  if (rule === "Elimination") {
    done(
      e.filter((x) => !x.out).length === 1,
      "Leave one competitor standing.",
    );
    winner = e.findIndex((x) => !x.out);
    if (k === "survival") scores = e.map((x) => Number(!x.out));
  } else if (rule === "Position") {
    done(
      new Set(e.map((x) => x.place)).size === n &&
        e.every((x) => int(x.place, n, 1)),
      "Enter unique finishing positions.",
    );
    winner = e.findIndex((x) => x.place === 1);
  } else if (rule === "Manual") {
    done(int(d.manual, n - 1, -1), "Select the winner.");
    winner = d.manual;
  } else if (winner === -2) winner = lead(scores, rule === "Lowest" && !best);
  done(winner >= 0 || g.draw || k === "cricket", "A winner is required.");
  return { scores, winner, lines: lines.filter(Boolean), summary };
}
export type Result = ReturnType<typeof evaluate>;
export function validate(op: string, p: any) {
  if (op === "saveSport") {
    const g = p.custom
      ? customSport(p.custom)
      : sports.find((g) => g.id === p.sheet.sport);
    check(
      g && (!g.custom || !sports.some((s) => s.id === g.id)),
      "Unknown sport.",
    );
    if (g.custom) checkCustom(g.custom);
    check(
      typeof p.played === "string" &&
        Number.isFinite(Date.parse(p.played)) &&
        int(p.duration, 864000) &&
        typeof p.notes === "string" &&
        p.notes.length <= 4000 &&
        typeof p.court === "string" &&
        p.court.length <= 160,
      "Check date, duration and notes.",
    );
    const sheet = p.sheet as Sheet;
    const prepared =
      sheet.quick && g.kind !== "cricket"
        ? { ...sheet, actions: [], playerStats: {} }
        : sheet;
    return { ...p, sheet: prepared, outcome: evaluate(g, prepared) };
  }
  if (op === "custom") {
    checkCustom(p.custom as Custom);
    check(
      p.id === p.custom.id && p.revision === p.custom.revision,
      "Reload the game.",
    );
  } else check(op === "archiveSport", "Unknown operation.");
  return p;
}
