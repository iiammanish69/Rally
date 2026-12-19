import { sports, customSport, type Custom, type Sheet } from "./sports.ts";
import type { Result } from "./engine.ts";
type Person = { id: string; name: string };
export type Extended = {
  sheet: Sheet;
  custom?: Custom;
  sides: (Person & { players: Person[]; roster: Person[] })[];
  outcome: Result;
  revision: number;
};
export const spec = (x: Extended) =>
  x.custom
    ? customSport(x.custom)
    : sports.find((g) => g.id === x.sheet.sport)!;
export const gameOf = (m: Match) => m.x?.sheet.sport || "badminton";
export const names = (m: Match) =>
  m.x?.sides.map((s) => s.name) || [m.an, m.bn];
export const ids = (m: Match) => m.x?.sides.map((s) => s.id) || [m.a, m.b];
export const winning = (m: Match) =>
  !m.winner ? "Draw" : names(m)[ids(m).indexOf(m.winner)];
export function normalize(club: Club) {
  const { results = [], ...base } = club;
  const more: Match[] = results.map((x) => {
    const [a, b] = x.sides,
      [u, v] = x.outcome.scores;
    return {
      id: x.id,
      created_at: x.created_at,
      updated_at: x.updated_at,
      played: x.played,
      notes: x.notes,
      court: x.court,
      creator: x.creator,
      duration: x.duration,
      x,
      a: a.id,
      b: b.id,
      an: a.name,
      bn: b.name,
      format: x.sheet.format,
      best: false,
      standard: false,
      margin: Math.abs(u - v),
      winner: x.sides[x.outcome.winner]?.id || "",
      games: [[u, v]],
      people: x.sides.flatMap((s, i) =>
        s.players.map((p) => ({
          player: p.id,
          name: p.name,
          side: i === 0 ? ("a" as const) : ("b" as const),
          competitor: s.id,
        })),
      ),
    };
  });
  return {
    ...base,
    matches: [...base.matches, ...more].sort(
      (a, b) =>
        Date.parse(b.played) - Date.parse(a.played) ||
        Date.parse(b.created_at) - Date.parse(a.created_at) ||
        a.id.localeCompare(b.id),
    ),
  };
}
export type Game = [number, number];
export type Entity = {
  id: string;
  name: string;
  archived: boolean;
  created_at: string;
  color?: string;
  initials?: string;
  photo?: string;
  members: string[];
};
export type Side = "a" | "b";
export type Match = {
  x?: Extended;
  id: string;
  a: string;
  b: string;
  an: string;
  bn: string;
  people: { player: string; name: string; side: Side; competitor?: string }[];
  games: Game[];
  winner: string;
  margin: number;
  played: string;
  format: string;
  best: boolean;
  standard: boolean;
  notes: string;
  court: string;
  duration?: number;
  updated_at: string;
  created_at: string;
  creator: string;
};
export type Club = {
  id: string;
  name: string;
  timezone: string;
  role: string;
  share: string;
  teams: Entity[];
  players: Entity[];
  matches: Match[];
  customs?: Custom[];
  results?: (Extended &
    Pick<
      Match,
      | "id"
      | "creator"
      | "played"
      | "updated_at"
      | "created_at"
      | "notes"
      | "court"
      | "duration"
    >)[];
  members?: { id: string; email: string; role: string }[];
  links?: { id: string; role: string }[];
};
export function valid([x, y]: Game, standard = true) {
  const h = Math.max(x, y),
    l = Math.min(x, y);
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    l >= 0 &&
    h <= 999 &&
    h !== l &&
    (!standard ||
      (h === 21 && l <= 19) ||
      (h >= 22 && h <= 30 && h - l === 2) ||
      (h === 30 && l === 29))
  );
}
export function tally(games: Game[]): Game {
  return games.reduce<Game>(
    ([a, b], [x, y]) => [a + Number(x > y), b + Number(y > x)],
    [0, 0],
  );
}
export function result(games: Game[], best: boolean, standard: boolean) {
  const goal = best ? 2 : 1;
  if (
    !games.every((g) => valid(g, standard)) ||
    Math.max(...tally(games.slice(0, -1))) >= goal
  )
    return;
  const [a, b] = tally(games);
  if (Math.max(a, b) === goal) return a > b ? "a" : "b";
}
export const score = (m: Match) => (m.best ? tally(m.games) : m.games[0]);
export function rank(items: Entity[], matches: Match[], players = false) {
  const same = new Set(matches.map(gameOf)).size <= 1;
  return items
    .map((item) => {
      let wins = 0,
        draws = 0,
        pf = 0,
        pa = 0,
        longest = 0,
        run = 0;
      const form: string[] = [];
      for (const m of matches) {
        const person = m.people.find((p) => p.player === item.id);
        const side = players
          ? person?.competitor || (person ? m[person.side] : undefined)
          : m.x?.sheet.mode !== "Players" && ids(m).includes(item.id)
            ? item.id
            : undefined;
        if (!side) continue;
        const win = side === m.winner;
        if (!m.winner) draws++;
        form.push(!m.winner ? "D" : win ? "W" : "L");
        if (win) wins++;
        run = win ? run + 1 : 0;
        longest = Math.max(longest, run);
        if (same && m.x && (!players || m.x.sheet.mode === "Players")) {
          const idx = ids(m).indexOf(side);
          pf += m.x.outcome.scores[idx];
          if (ids(m).length === 2) pa += m.x.outcome.scores[1 - idx];
        } else if (same && !players && !m.x)
          for (const [x, y] of m.games) {
            pf += side === m.a ? x : y;
            pa += side === m.a ? y : x;
          }
      }
      const played = form.length;
      return {
        ...item,
        wins,
        played,
        draws,
        losses: played - wins - draws,
        rate: played ? (100 * wins) / played : 0,
        pf,
        pa,
        diff: pf - pa,
        longest,
        streak:
          form.findIndex((f) => f !== "W") < 0
            ? played
            : form.findIndex((f) => f !== "W"),
        form: form.slice(0, 5).reverse(),
      };
    })
    .sort((a, b) => b.wins - a.wins || b.rate - a.rate || b.diff - a.diff);
}
