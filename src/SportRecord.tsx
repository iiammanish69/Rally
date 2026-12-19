import { useState, useEffect, useRef } from "react";
import { Plus, Undo2, Check, Timer } from "lucide-react";
import { DateTime as DT } from "luxon";
import { useClub } from "./main";
import { Picker } from "./record";
import { Num } from "./Selector";
import { uid, get, put, go, errorText } from "./api";
import {
  initial,
  entry,
  period,
  type Sport,
  type Sheet,
  type Outcome,
} from "./sports";
import { unit, series } from "./sports";
import { evaluate, darts } from "./engine";
import type { Match } from "./game";
type Draft = {
  sheet: Sheet;
  id: string;
  revision: number;
  mutation: string;
  notes: string;
  court: string;
  when: string;
  started: number;
  seconds: number;
  custom?: Sport["custom"];
};
export default function SportRecord({
  game: g,
  old,
  live,
}: {
  game: Sport;
  old?: Match;
  live: boolean;
}) {
  const { c, user, save, today, notify, selectSport, admin } = useClub();
  const key = ["sport-v1", user, c.id, g.id, old?.id || "new"].join(":");
  const k = g.kind,
    fixed = ["chess", "survival"].includes(k);
  function fresh(): Draft {
    return {
      id: old?.id || uid(),
      revision: old?.x?.revision || 0,
      mutation: uid(),
      sheet: old?.x?.sheet || { ...initial(g), quick: !live && !fixed },
      custom: g.custom,
      notes: old?.notes || "",
      court: old?.court || "",
      when: (old ? DT.fromISO(old.played).setZone(c.timezone) : today).toFormat(
        "yyyy-MM-dd'T'HH:mm",
      ),
      started: 0,
      seconds:
        old?.duration === (old?.x?.sheet.minutes || 0) * 60
          ? 0
          : old?.duration || 0,
    };
  }
  const [draft, set] = useState<Draft>(() => {
    try {
      const cached = JSON.parse(get(key));
      // A recovered draft can already have reached the server if the phone lost the response.
      return cached && !(!old && c.matches.some((m) => m.id === cached.id))
        ? cached
        : fresh();
    } catch {
      return fresh();
    }
  });
  const undo = useRef<Draft[]>([]),
    [busy, wait] = useState(false),
    [err, fail] = useState(""),
    [saved, success] = useState(""),
    [time, tick] = useState(Date.now()),
    [visit, points] = useState(0),
    [double, checkout] = useState(false);
  const d = draft.sheet,
    e = d.entries,
    n = e.length,
    p = d.periods,
    team = d.mode === "Teams",
    pool = team ? c.teams : c.players;
  const labels = e.map(
    (x, i) =>
      old?.x?.sides.find((s) => s.id === x.id)?.name ||
      pool.find((v) => v.id === x.id)?.name ||
      (team ? "Team " : "Player ") + (i + 1),
  );
  const elapsed =
    draft.seconds +
    (draft.started
      ? Math.max(0, Math.floor((time - draft.started) / 1000))
      : 0);
  useEffect(() => {
    if (!draft.started || saved) return;
    const h = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(h);
  }, [draft.started, saved]);
  useEffect(() => {
    if (saved) return;
    try {
      put(key, JSON.stringify(draft));
    } catch {
      fail("Storage full. This draft is only available until you leave.");
    }
  }, [key, draft, saved]);
  function change(fn: (s: Sheet, t: Draft) => void) {
    if (busy) return;
    const copy = structuredClone(draft);
    copy.mutation = uid();
    fn(copy.sheet, copy);
    if (undo.current.length >= 60) undo.current.shift();
    undo.current.push(draft);
    set(copy);
    fail("");
  }
  function reset() {
    undo.current = [];
    set(fresh());
    fail("");
    success("");
  }
  const patch = (v: Partial<Sheet>) => change((s) => Object.assign(s, v));
  const edit = (v: Partial<Draft>) => change((_, t) => Object.assign(t, v));
  function size(add: boolean, i = 0) {
    change((s) => {
      if (add) s.entries.push(entry());
      else s.entries.splice(i, 1);
      for (const r of s.periods) {
        if (add) {
          r.values.push(g.fields.map(() => 0));
          r.extra.push(0);
          r.tie.push(0);
        } else {
          r.values.splice(i, 1);
          r.extra.splice(i, 1);
          r.tie.splice(i, 1);
        }
      }
      if (!add)
        s.actions = s.actions
          .filter((a) => a.side !== i)
          .map((a) => ({ ...a, side: a.side > i ? a.side - 1 : a.side }));
      s.playerStats = {};
    });
  }
  let result,
    issue = "";
  try {
    result = evaluate(g, d, false);
  } catch (error) {
    issue = errorText(error);
  }
  async function submit() {
    if (busy) return;
    try {
      const outcome = evaluate(g, d);
      if (
        outcome.winner === -1 &&
        outcome.scores.every((x) => x === 0) &&
        !confirm("Save this scoreless draw?")
      )
        return;
      const date = DT.fromISO(draft.when, { zone: c.timezone });
      if (!date.isValid) throw Error("Enter a valid date and time.");
      wait(true);
      const { sheet, id, revision, mutation, notes, court, custom } = draft;
      await save("saveSport", {
        sheet,
        id,
        revision,
        mutation,
        notes,
        court,
        custom,
        played: date.toUTC().toISO(),
        duration:
          elapsed ||
          (k === "kho"
            ? d.minutes * 60 * d.periods.length * 2
            : d.minutes * 60),
      });
      try {
        localStorage.removeItem(key);
      } catch {
        /* committed on server */
      }
      success(id);
      notify("Match saved");
    } catch (error) {
      fail(errorText(error));
    } finally {
      wait(false);
    }
  }
  if (saved)
    return (
      <div className="panel narrow stack">
        <h1>Match saved</h1>
        <button
          className="primary"
          onClick={() => {
            selectSport(g.id);
            go("matches/" + saved);
          }}
        >
          View result
        </button>
        <button
          onClick={() => {
            if (old) {
              selectSport(g.id);
              go("record");
            } else reset();
          }}
        >
          Record another match
        </button>
      </div>
    );
  const detailed = !d.quick,
    best = series(g) || k === "darts",
    personal = k === "maps" || k === "cod",
    goal = k === "football" || k === "handball";
  const label = (i: number) =>
    k === "chess"
      ? ["White", "Black"][i]
      : k === "cricket"
        ? "Batting " + (i ? "second" : "first")
        : (team ? "Team " : "Player ") + (i + 1);
  const special = ["tennis", "darts", "bowling"].includes(k);
  const canAdd =
    series(g) ||
    [
      "kho",
      "carrom",
      "basket",
      "baseball",
      "party",
      "rounds",
      "tic",
      "cod",
    ].includes(k);
  const choose = (
    title: string,
    value: string,
    options: string[],
    on: (v: string) => void,
  ) => (
    <label>
      {title}
      <select value={value} onChange={(ev) => on(ev.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
  const num = (
    title: string,
    key:
      | "target"
      | "best"
      | "minutes"
      | "legs"
      | "wickets"
      | "overs"
      | "balls"
      | "kill"
      | "moves",
  ) => <Num label={title} value={d[key]} set={(v) => patch({ [key]: v })} />;
  const tickbox = (title: string, value: boolean, on: (v: boolean) => void) => (
    <label className="row">
      <input
        type="checkbox"
        checked={value}
        onChange={(ev) => on(ev.target.checked)}
      />
      {title}
    </label>
  );
  const winner = (value: number, set: (v: number) => void, draw = false) => (
    <label>
      Winner
      <select value={value} onChange={(ev) => set(+ev.target.value)}>
        <option value={-2} disabled>
          Choose winner
        </option>
        {draw && <option value={-1}>Draw</option>}
        {labels.map((x, i) => (
          <option key={i} value={i}>
            {x}
          </option>
        ))}
      </select>
    </label>
  );
  const increment = (value: number, set: (v: number) => void, steps = [1]) => (
    <div className="row">
      {steps.map((x, i) => (
        <button key={i} onClick={() => set(value + x)}>
          +{x}
        </button>
      ))}
    </div>
  );
  const pointTennis = k === "tennis" && d.pointMode;
  let turn = 0;
  if (k === "darts" && !issue) turn = darts(d).turn;
  return (
    <div className="stack narrow sport-record">
      <div className="between">
        <div>
          <small>{g.name}</small>
          <h1>
            {old ? "Edit result" : live ? "Live scoreboard" : "Record match"}
          </h1>
        </div>
        <button
          onClick={() => {
            if (confirm("Discard this draft?")) reset();
          }}
        >
          Reset
        </button>
      </div>
      {draft.custom?.revision !== g.custom?.revision && (
        <p className="notice">
          Game rules changed. Reset to use current rules.
        </p>
      )}
      {!fixed && (
        <div className="row">
          {["Quick result", "Detailed scoring"].map((x, i) => (
            <button
              key={x}
              className={d.quick === !i ? "chosen" : ""}
              onClick={() => {
                if (k === "cricket" && !i && detailed) {
                  change((s) => {
                    s.quick = true;
                    for (const v of s.periods[0].values) {
                      v[0] += v[1];
                      v[1] = 0;
                      v[3] = 0;
                    }
                  });
                } else patch({ quick: !i });
              }}
            >
              {x}
            </button>
          ))}
        </div>
      )}
      <section className="panel stack">
        <div className="sport-grid">
          {!g.custom &&
            k !== "battle" &&
            choose("Competitors", d.mode, ["Teams", "Players"], (v) =>
              patch({
                mode: v as Sheet["mode"],
                entries: e.map((x) => ({ ...x, id: "", roster: [] })),
                playerStats: {},
              }),
            )}
          {g.formats.length > 0 &&
            choose(
              k === "darts" ? "Starting points" : "Format",
              d.format,
              g.formats,
              (v) =>
                patch({
                  format: v,
                  ...(k === "battle"
                    ? {
                        mode: v === "Solo" ? "Players" : "Teams",
                        entries: e.map(entry),
                        playerStats: {},
                      }
                    : {}),
                }),
            )}
          {best &&
            !g.custom &&
            (k === "maps"
              ? choose("Best of", String(d.best), ["1", "3", "5"], (v) =>
                  patch({ best: +v }),
                )
              : num("Best of", "best"))}
          {!!g.target &&
            !g.custom &&
            !["maps"].includes(k) &&
            (!d.quick || !best) &&
            num(k === "tennis" ? "Games per set" : "Target score", "target")}
          {k === "cricket" && (
            <>
              {num("Overs", "overs")}
              {num("Wicket limit", "wickets")}
              {detailed && num("Balls per over", "balls")}
            </>
          )}
          {k === "battle" && detailed && (
            <>
              {num("Points per kill", "kill")}
              <label>
                Points by place
                <input
                  value={d.placement}
                  onChange={(ev) => patch({ placement: ev.target.value })}
                />
              </label>
            </>
          )}
          {k === "darts" && detailed && num("Legs to win a set", "legs")}
          {["party"].includes(k) &&
            choose(
              "Winner",
              d.rule,
              ["Highest", "Lowest", "Position", "Elimination"],
              (x) => patch({ rule: x as Outcome }),
            )}
          {k === "sets" &&
            detailed &&
            tickbox("Win by two", d.byTwo, (v) => patch({ byTwo: v }))}
          {k === "tennis" && detailed && (
            <>
              {tickbox("Tie-break", d.tiebreak, (v) => patch({ tiebreak: v }))}
              {tickbox("Point by point", d.pointMode, (v) =>
                patch({ pointMode: v }),
              )}
            </>
          )}
        </div>
        {detailed &&
          ["volleyball", "throwball"].includes(g.id) &&
          d.best > 1 && <p>Deciding set to {Math.min(15, d.target)}</p>}
        {k === "maps" && detailed && (
          <p>
            First to 13 rounds.{" "}
            {g.id === "cs2"
              ? "Overtime in six-round blocks."
              : "Win by two in overtime."}
          </p>
        )}
        {g.custom && (
          <p>
            {g.custom.rule} ·{" "}
            {g.custom.best > 1
              ? "Best of " + d.best
              : g.rounds + (g.rounds === 1 ? " round" : " rounds")}
            {g.target ? " · Target " + g.target : ""}
            {g.custom.notes ? " · " + g.custom.notes : ""}
          </p>
        )}
        {team &&
          c.players.length > 0 &&
          e.some((x) => x.id && !x.roster.length) && (
            <p>Choose who played under Playing to update individual stats.</p>
          )}
        {pool.filter((t) => !t.archived).length < n && (
          <p>
            {admin ? (
              <a className="more" href={team ? "#/teams/add" : "#/players"}>
                Add {team ? "teams" : "players"} →
              </a>
            ) : (
              "Ask an admin to add competitors."
            )}
          </p>
        )}
        {e.map((x, i) => (
          <div className="stack side-row" key={i}>
            <div className="sport-grid">
              <label>
                {label(i)}
                <select
                  value={x.id}
                  onChange={(ev) =>
                    change((s) => {
                      s.entries[i].id = ev.target.value;
                      s.entries[i].roster = [];
                      s.playerStats = {};
                    })
                  }
                >
                  <option value="">Select…</option>
                  {pool
                    .filter((t) => !t.archived || t.id === x.id)
                    .map((t) => (
                      <option
                        key={t.id}
                        disabled={e.some((o, j) => j !== i && o.id === t.id)}
                        value={t.id}
                      >
                        {t.name}
                      </option>
                    ))}
                </select>
              </label>
              {d.quick && k === "cricket" && (
                <>
                  {[0, 2].map((f) => (
                    <Num
                      key={f}
                      label={f ? "Wickets" : "Runs incl. extras"}
                      value={p[0].values[i][f]}
                      set={(v) =>
                        change((s) => (s.periods[0].values[i][f] = v))
                      }
                    />
                  ))}
                </>
              )}
              {d.quick && k !== "cricket" && (
                <div>
                  <Num
                    label={unit(g) + (best ? " won" : "")}
                    max={best ? Math.ceil(d.best / 2) : 1000000}
                    value={x.score}
                    set={(v) => change((s) => (s.entries[i].score = v))}
                  />
                  {(live || g.custom) &&
                    increment(
                      x.score,
                      (v) => change((s) => (s.entries[i].score = v)),
                      best ? [1] : g.steps,
                    )}
                </div>
              )}
              {["tekken", "mortal-kombat"].includes(g.id) && (
                <label>
                  Character
                  <input
                    value={x.label}
                    onChange={(ev) =>
                      change((s) => (s.entries[i].label = ev.target.value))
                    }
                  />
                </label>
              )}
              {(d.rule === "Position" || k === "party") && (
                <Num
                  label="Position"
                  value={x.place}
                  set={(v) => change((s) => (s.entries[i].place = v))}
                />
              )}
              {(d.rule === "Elimination" || k === "party") &&
                tickbox("Eliminated", x.out, (v) =>
                  change((s) => (s.entries[i].out = v)),
                )}
            </div>
            {team && x.id && (
              <details>
                <summary>Playing · {x.roster.length} selected</summary>
                <Picker
                  items={c.players
                    .filter((t) => !t.archived || x.roster.includes(t.id))
                    .sort((a, b) => {
                      const r =
                        c.teams.find((t) => t.id === x.id)?.members || [];
                      return +r.includes(b.id) - +r.includes(a.id);
                    })}
                  selected={x.roster}
                  exclude={e.flatMap((o, j) => (i === j ? [] : o.roster))}
                  update={(v) =>
                    change((s) => {
                      s.entries[i].roster = v;
                      for (const id of x.roster)
                        if (!v.includes(id)) delete s.playerStats[id];
                    })
                  }
                />
              </details>
            )}
            {personal &&
              detailed &&
              (team ? x.roster : [x.id]).filter(Boolean).map((id) => (
                <details key={id}>
                  <summary>
                    {c.players.find((t) => t.id === id)?.name} · K/D/A
                  </summary>
                  <div className="sport-grid">
                    {["Kills", "Deaths", "Assists"].map((t, j) => (
                      <Num
                        key={j}
                        label={t}
                        value={d.playerStats[id]?.[j] || 0}
                        set={(v) =>
                          change((s) => {
                            (s.playerStats[id] ??= [0, 0, 0])[j] = v;
                          })
                        }
                      />
                    ))}
                  </div>
                </details>
              ))}
            {g.multi && !g.custom && n > 2 && (
              <button onClick={() => size(false, i)}>Remove {label(i)}</button>
            )}
          </div>
        ))}
        {g.multi && !g.custom && n < 100 && (
          <button onClick={() => size(true)}>
            <Plus />
            Add {team ? "team" : "player"}
          </button>
        )}
      </section>
      {(live || detailed || k === "cricket") && (
        <section className="stack panel">
          <div className="between">
            <h2>{unit(g)}</h2>
            <button
              onClick={() => {
                tick(Date.now());
                edit({
                  seconds: elapsed,
                  started: draft.started ? 0 : Date.now(),
                });
              }}
            >
              <Timer />
              {draft.started ? "Pause" : "Start"} · {Math.floor(elapsed / 60)}:
              {String(elapsed % 60).padStart(2, "0")}
            </button>
          </div>
          {result && (
            <>
              <div className="sport-grid">
                {labels.map((t, i) => (
                  <div className="text-center" key={i}>
                    <small>{t}</small>
                    <div className="digit">{result.scores[i]}</div>
                  </div>
                ))}
              </div>
              {result.lines.slice(-4).map((l, i) => (
                <p key={i}>{l}</p>
              ))}
              {result.summary && <p>{result.summary}</p>}
            </>
          )}
          {issue && <p role="alert">{issue}</p>}
        </section>
      )}
      {k === "chess" && (
        <section className="panel stack">
          {choose(
            "Ending",
            d.reason,
            [
              "Checkmate",
              "Resignation",
              "Timeout",
              "Stalemate",
              "Agreement",
              "Repetition",
              "Insufficient material",
            ],
            (reason) => patch({ reason }),
          )}
          {["Checkmate", "Resignation", "Timeout"].includes(d.reason) &&
            winner(d.manual, (manual) => patch({ manual }))}
          <label>
            Time control
            <input
              placeholder="10 + 5"
              value={d.control}
              onChange={(ev) => patch({ control: ev.target.value })}
            />
          </label>
          {num("Moves", "moves")}
        </section>
      )}
      {d.rule === "Manual" &&
        winner(d.manual, (manual) => patch({ manual }), g.draw)}
      {detailed && (pointTennis || (special && k !== "tennis")) && (
        <section className="stack panel">
          {pointTennis && (
            <div className="sport-grid">
              {labels.map((t, i) => (
                <button
                  key={i}
                  onClick={() =>
                    change((s) => s.actions.push({ side: i, value: 1 }))
                  }
                >
                  {t} +1
                </button>
              ))}
            </div>
          )}
          {k === "darts" && (
            <>
              <p>
                Enter one visit at a time. Mark a double to check out. A bust
                passes the turn.
              </p>
              <Num
                label={labels[turn] + " · Visit total"}
                max={180}
                value={visit}
                set={points}
              />
              {tickbox("Double checkout", double, checkout)}
              <button
                onClick={() => {
                  change((s) =>
                    s.actions.push({ side: turn, value: visit, double }),
                  );
                  checkout(false);
                  points(0);
                }}
              >
                Record visit
              </button>
            </>
          )}
          {k === "bowling" &&
            labels.map((t, i) => (
              <div key={i}>
                <b>{t}</b>
                <p>
                  {d.actions
                    .filter((a) => a.side === i)
                    .map((a) => a.value)
                    .join(" · ") || "Rolls"}
                </p>
                <div className="row">
                  {Array.from({ length: 11 }, (_, value) => (
                    <button
                      key={value}
                      onClick={() =>
                        change((s) => s.actions.push({ side: i, value }))
                      }
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          <button
            disabled={!d.actions.length}
            onClick={() => patch({ actions: d.actions.slice(0, -1) })}
          >
            Remove last{" "}
            {k === "darts" ? "visit" : pointTennis ? "point" : "roll"}
          </button>
        </section>
      )}
      {detailed &&
        !["chess", "survival", "bowling", "darts"].includes(k) &&
        !pointTennis && (
          <>
            {p.map((r, j) => (
              <section className="panel stack" key={j}>
                <div className="between">
                  <h2>
                    {j >= g.rounds && k === "basket"
                      ? "Overtime " + (j - g.rounds + 1)
                      : k === "cricket"
                        ? "Innings"
                        : g.period + " " + (j + 1)}
                  </h2>
                  {canAdd &&
                    j === p.length - 1 &&
                    j >= (series(g) ? 1 : g.rounds) && (
                      <button
                        onClick={() => patch({ periods: p.slice(0, -1) })}
                      >
                        Remove
                      </button>
                    )}
                </div>
                {k === "cricket" && (
                  <p>
                    Runs off the bat exclude extras. Record legal deliveries
                    only.
                  </p>
                )}
                {k === "maps" && (
                  <label>
                    Map name
                    <input
                      value={r.label}
                      onChange={(ev) =>
                        change((s) => (s.periods[j].label = ev.target.value))
                      }
                    />
                  </label>
                )}
                {["rocket-league", "clash-royale"].includes(g.id) &&
                  tickbox("Overtime", r.overtime, (v) =>
                    change((s) => (s.periods[j].overtime = v)),
                  )}
                {k === "tic" ? (
                  winner(
                    r.decider,
                    (v) => change((s) => (s.periods[j].decider = v)),
                    true,
                  )
                ) : (
                  <div
                    className={g.fields.length === 1 ? "sport-grid" : "stack"}
                  >
                    {r.values.map((row, i) => (
                      <div className="stack" key={i}>
                        <b>
                          {labels[i]}
                          {k === "kho"
                            ? " · Turn " + (i + 1)
                            : k === "cricket"
                              ? " · Innings " + (i + 1)
                              : ""}
                        </b>
                        <div
                          className={row.length > 1 ? "sport-grid" : "stack"}
                        >
                          {row.map((v, f) => {
                            const set = (x: number) =>
                              change((s) => (s.periods[j].values[i][f] = x));
                            return (
                              <div key={f}>
                                <Num label={g.fields[f]} value={v} set={set} />
                                {(live ||
                                  row.length === 1 ||
                                  k === "basket" ||
                                  k === "cricket") &&
                                  increment(
                                    v,
                                    set,
                                    k === "cricket" && !f
                                      ? [1, 2, 3, 4, 6]
                                      : row.length === 1
                                        ? g.steps
                                        : [1],
                                  )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {g.id === "pool" && (
                  <label>
                    Rack winner
                    <select
                      value={r.decider}
                      onChange={(ev) =>
                        change((s) => (s.periods[j].decider = +ev.target.value))
                      }
                    >
                      <option value={-1}>By balls</option>
                      {labels.map((v, i) => (
                        <option key={i} value={i}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {((goal && j === 1) || (k === "tennis" && d.tiebreak)) && (
                  <details>
                    <summary>
                      {goal ? "Extra time & penalties" : "Tie-break points"}
                    </summary>
                    <div className="sport-grid">
                      {(["extra", "tie"] as const).flatMap((x) =>
                        !goal && x === "extra"
                          ? []
                          : r[x].map((v, i) => (
                              <Num
                                key={x + i}
                                label={
                                  labels[i] +
                                  " · " +
                                  (x === "extra"
                                    ? "Extra time"
                                    : goal
                                      ? "Penalties"
                                      : "Tie-break")
                                }
                                value={v}
                                set={(val) =>
                                  change((s) => (s.periods[j][x][i] = val))
                                }
                              />
                            )),
                      )}
                    </div>
                  </details>
                )}
              </section>
            ))}
            {canAdd && p.length < (series(g) ? d.best : 100) && (
              <button onClick={() => patch({ periods: [...p, period(g, n)] })}>
                <Plus />
                Add {k === "basket" ? "overtime" : g.period.toLowerCase()}
              </button>
            )}
          </>
        )}
      <section className="panel stack">
        <label>
          Played · {c.timezone}
          <input
            type="datetime-local"
            value={draft.when}
            onChange={(ev) => edit({ when: ev.target.value })}
          />
        </label>
        {num(k === "kho" ? "Turn minutes" : "Match minutes", "minutes")}
        <details>
          <summary>Location, rules & notes</summary>
          <div className="stack">
            <label>
              Location
              <input
                value={draft.court}
                onChange={(ev) => edit({ court: ev.target.value })}
              />
            </label>
            <label>
              Local rules
              <textarea
                value={d.rules}
                onChange={(ev) => patch({ rules: ev.target.value })}
              />
            </label>
            <label>
              Notes
              <textarea
                value={draft.notes}
                onChange={(ev) => edit({ notes: ev.target.value })}
              />
            </label>
            {draft.seconds > 0 && !draft.started && (
              <Num
                label="Recorded seconds"
                value={draft.seconds}
                set={(seconds) => edit({ seconds })}
              />
            )}
          </div>
        </details>
      </section>
      <div className="actions stack">
        {live && result && n === 2 && (
          <div className="between">
            <b>{labels[0]}</b>
            <strong>{result.scores.join(" – ")}</strong>
            <b>{labels[1]}</b>
          </div>
        )}
        {err && (
          <p role="alert" className="notice">
            {err}
          </p>
        )}
        <div className="row">
          <button
            disabled={!undo.current.length || busy}
            onClick={() => {
              set(undo.current.pop()!);
              fail("");
            }}
          >
            <Undo2 />
            Undo
          </button>
          <button disabled={busy} className="primary" onClick={submit}>
            <Check />
            {busy ? "Saving…" : "Save match"}
          </button>
        </div>
      </div>
    </div>
  );
}
