export type Mode = "Teams" | "Players";
export type Outcome =
  "Highest" | "Lowest" | "Elimination" | "Position" | "Manual";
export type Custom = {
  id: string;
  name: string;
  mode: Mode;
  count: number;
  size: number;
  rounds: number;
  minutes: number;
  target: number;
  best: number;
  rule: Outcome;
  draw: boolean;
  steps: string;
  notes: string;
  archived: boolean;
  revision: number;
};
export type Sport = {
  id: string;
  name: string;
  category: string;
  kind: string;
  unit: string;
  mode: Mode;
  multi: boolean;
  draw: boolean;
  best: number;
  target: number;
  rounds: number;
  fields: string[];
  formats: string[];
  period: string;
  steps: number[];
  custom?: Custom;
};
const outdoor = "Outdoor sports",
  racket = "Racket sports",
  indoor = "Indoor games",
  casual = "Casual games",
  esports = "Esports";
const registry: Sport[] = [];
function add(
  category: string,
  names: string,
  kind: string,
  unit: string,
  options: Partial<Sport> = {},
) {
  for (const name of names.split("|")) {
    const id = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/-$/, "");
    registry.push({
      id,
      name,
      category,
      kind,
      unit,
      mode: "Teams",
      multi: false,
      draw: false,
      best: 1,
      target: 0,
      rounds: 1,
      fields: [unit],
      formats: [],
      period: "Round",
      steps: [1],
      ...options,
    });
  }
}
const individual = { mode: "Players" as const };
const doubles = { formats: ["Singles", "Doubles"] };
const football = { rounds: 2, period: "Half", draw: true };
add(outdoor, "Cricket|Gully Cricket|Box Cricket", "cricket", "Runs", {
  draw: true,
  fields: ["Runs off bat", "Extras", "Wickets", "Legal balls"],
  period: "Innings",
});
add(outdoor, "Football|Hockey|Futsal", "football", "Goals", football);
add(outdoor, "Basketball", "basket", "Points", {
  rounds: 4,
  fields: ["Free throws", "Two-pointers", "Three-pointers"],
  period: "Quarter",
  steps: [1, 2, 3],
});
add(outdoor, "Volleyball|Throwball", "sets", "Points", {
  target: 25,
  best: 5,
  period: "Set",
});
add(outdoor, "Kabaddi", "kabaddi", "Points", {
  rounds: 2,
  fields: ["Raids", "Tackles", "Bonus", "All-out points"],
  period: "Half",
});
add(outdoor, "Kho-Kho", "kho", "Points", {
  rounds: 2,
  period: "Innings",
  draw: true,
});
add(outdoor, "Rugby", "rugby", "Points", {
  fields: ["Tries", "Conversions", "Penalties", "Drop goals"],
  draw: true,
});
add(outdoor, "Baseball", "baseball", "Runs", {
  rounds: 9,
  fields: ["Runs", "Outs"],
  period: "Inning",
});
add(outdoor, "Handball", "handball", "Goals", {
  ...football,
  fields: ["Open play", "Penalty goals"],
});
add(outdoor, "Dodgeball", "series", "Eliminations", { best: 3 });
add(racket, "Badminton", "badminton", "Points", {
  ...doubles,
  target: 21,
  best: 3,
  period: "Game",
});
add(racket, "Table Tennis|Squash|Pickleball", "sets", "Points", {
  ...doubles,
  target: 11,
  best: 3,
  period: "Game",
});
add(racket, "Lawn Tennis|Padel", "tennis", "Games", {
  ...doubles,
  best: 3,
  period: "Set",
  target: 6,
});
add(indoor, "Chess", "chess", "Result", { ...individual, draw: true });
add(indoor, "Carrom", "carrom", "Points", {
  ...doubles,
  target: 25,
  period: "Board",
  fields: ["Points", "Queens"],
});
add(indoor, "Pool", "series", "Balls", {
  ...individual,
  period: "Rack",
  best: 3,
  fields: ["Balls", "Fouls"],
  formats: ["8-ball", "9-ball", "Straight pool"],
});
add(indoor, "Snooker|Billiards", "series", "Points", {
  ...individual,
  period: "Frame",
  best: 3,
  fields: ["Points", "Fouls"],
});
add(indoor, "Bowling", "bowling", "Pins", {
  ...individual,
  multi: true,
  period: "Frame",
  rounds: 10,
  draw: true,
});
add(indoor, "Darts", "darts", "Sets", {
  ...individual,
  period: "Set",
  formats: ["501", "301"],
});
add(indoor, "Foosball", "target", "Goals", { target: 10 });
add(indoor, "Air Hockey", "target", "Goals", { target: 7 });
add(indoor, "Arm Wrestling", "series", "Wins", { ...individual, best: 3 });
add(casual, "Ludo|UNO|Monopoly|Playing Cards", "party", "Points", {
  ...individual,
  multi: true,
  draw: true,
});
add(casual, "Jenga", "survival", "Standing", { ...individual, multi: true });
add(casual, "Dumb Charades", "rounds", "Correct guesses", {
  multi: true,
  draw: true,
});
add(casual, "Antakshari", "party", "Points", { multi: true, draw: true });
add(casual, "Tic-Tac-Toe", "tic", "Wins", { ...individual, draw: true });
add(esports, "BGMI|Free Fire", "battle", "Points", {
  multi: true,
  formats: ["Squad", "Duo", "Solo"],
  fields: ["Eliminations", "Placement"],
});
add(esports, "Valorant|CS2", "maps", "Rounds", { period: "Map", target: 13 });
add(esports, "EA FC (FIFA)|eFootball", "football", "Goals", football);
add(esports, "Call of Duty", "cod", "Score", {
  formats: [
    "Team deathmatch",
    "Hardpoint",
    "Domination",
    "Search and destroy",
    "Custom",
  ],
  fields: ["Score", "Kills", "Deaths", "Assists"],
});
add(esports, "Rocket League", "series", "Goals", { best: 3, period: "Game" });
add(esports, "Tekken|Mortal Kombat", "series", "Rounds", {
  ...individual,
  best: 3,
  period: "Fight",
});
add(esports, "Clash Royale", "series", "Crowns", {
  ...individual,
  best: 3,
  period: "Game",
});
export const sports = registry;
export const badminton = registry.find((g) => g.id === "badminton")!;
export const outcomes: Outcome[] = [
  "Highest",
  "Lowest",
  "Elimination",
  "Position",
  "Manual",
];
export function customSport(c: Custom): Sport {
  return {
    ...badminton,
    id: c.id,
    name: c.name,
    category: "Custom games",
    kind: "custom",
    target: c.target,
    best: c.best,
    mode: c.mode,
    draw: c.draw,
    multi: c.count > 2,
    period: "Round",
    formats: [],
    rounds: c.rounds,
    steps: c.steps.split(",").map(Number),
    custom: c,
  };
}
export function checkCustom(c: Custom) {
  if (
    typeof c.steps !== "string" ||
    typeof c.name !== "string" ||
    typeof c.id !== "string" ||
    !Number.isInteger(c.revision) ||
    c.revision < 0
  )
    throw Error("Invalid custom game.");
  if (
    !c.name.trim() ||
    c.name.length > 60 ||
    !["Teams", "Players"].includes(c.mode) ||
    !outcomes.includes(c.rule) ||
    typeof c.draw !== "boolean" ||
    typeof c.archived !== "boolean" ||
    typeof c.notes !== "string" ||
    c.notes.length > 2000
  )
    throw Error("Check game name and rules.");
  for (const [n, min, max] of [
    [c.count, 2, 100],
    [c.size, 1, 100],
    [c.rounds, 1, 100],
    [c.minutes, 0, 1440],
    [c.target, 0, 1000000],
    [c.best, 1, 99],
  ])
    if (!Number.isInteger(n) || n < min || n > max)
      throw Error("Check counts and limits.");
  if (
    c.best % 2 === 0 ||
    (c.best > 1 && (c.count !== 2 || !["Highest", "Lowest"].includes(c.rule)))
  )
    throw Error(
      "Series need two competitors, highest or lowest scoring, and an odd length.",
    );
  if (!/^\s*[1-9]\d{0,4}(\s*,\s*[1-9]\d{0,4}){0,7}\s*$/.test(c.steps))
    throw Error("Use up to eight positive increments separated by commas.");
}
export type Entry = {
  id: string;
  roster: string[];
  label: string;
  place: number;
  out: boolean;
  score: number;
};
export type Period = {
  values: number[][];
  label: string;
  extra: number[];
  tie: number[];
  overtime: boolean;
  decider: number;
};
export type Action = { side: number; value: number; double?: boolean };
export type Sheet = {
  sport: string;
  version: 1;
  mode: Mode;
  format: string;
  quick: boolean;
  entries: Entry[];
  periods: Period[];
  actions: Action[];
  best: number;
  target: number;
  byTwo: boolean;
  overs: number;
  wickets: number;
  balls: number;
  kill: number;
  placement: string;
  rule: Outcome;
  manual: number;
  reason: string;
  control: string;
  moves: number;
  rules: string;
  minutes: number;
  legs: number;
  tiebreak: boolean;
  pointMode: boolean;
  playerStats: Record<string, number[]>;
};
export const entry = (): Entry => ({
  id: "",
  roster: [],
  label: "",
  place: 0,
  out: false,
  score: 0,
});
export function period(g: Sport, n: number): Period {
  return {
    label: "",
    values: Array.from({ length: n }, () => g.fields.map(() => 0)),
    extra: Array(n).fill(0),
    tie: Array(n).fill(0),
    overtime: false,
    decider: -1,
  };
}
export function initial(g: Sport): Sheet {
  const n = g.custom?.count ?? 2;
  return {
    sport: g.id,
    version: 1,
    mode: g.mode,
    format: g.formats[0] || g.name,
    quick: true,
    entries: Array.from({ length: n }, entry),
    periods: Array.from(
      {
        length:
          g.kind === "sets" ||
          g.kind === "series" ||
          g.kind === "maps" ||
          g.kind === "tennis" ||
          g.best > 1
            ? 1
            : g.rounds,
      },
      () => period(g, n),
    ),
    actions: [],
    best: g.best,
    target: g.target,
    byTwo: true,
    overs: g.name === "Cricket" ? 20 : 6,
    wickets: 10,
    balls: 6,
    kill: 1,
    placement: "10,6,5,4,3,2,1",
    rule: g.custom?.rule ?? (g.kind === "survival" ? "Elimination" : "Highest"),
    manual: -2,
    reason: "Checkmate",
    control: "",
    moves: 0,
    rules: g.custom?.notes || "",
    minutes:
      g.custom?.minutes ??
      ((
        {
          football: 90,
          hockey: 60,
          futsal: 40,
          handball: 60,
          "rocket-league": 5,
        } as Record<string, number>
      )[g.id] ||
        0),
    legs: 1,
    tiebreak: true,
    pointMode: false,
    playerStats: {},
  };
}
export const series = (g: Sport) =>
  ["sets", "tennis", "maps", "series"].includes(g.kind) ||
  (g.kind === "custom" && g.best > 1);
export const unit = (g: Sport) => (series(g) ? g.period + "s" : g.unit);
