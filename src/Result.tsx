import { DateTime } from "luxon";
import { useClub, Share } from "./main";
import { spec, winning, type Match } from "./game";
import { go, uid, errorText } from "./api";
export function Result({ m }: { m: Match }) {
  const { c, write, save, notify, prefix } = useClub();
  const x = m.x!,
    g = spec(x),
    d = x.sheet,
    o = x.outcome;
  const when = DateTime.fromISO(m.played)
    .setZone(c.timezone)
    .toFormat("ccc, d LLL yyyy · h:mm a");
  const summary = [m.winner ? winning(m) + " won" : "Draw", o.summary]
    .filter(Boolean)
    .join(" · ");
  const lines = x.sides.map((s, i) => s.name + "  " + o.scores[i]);
  function image() {
    const el = document.createElement("canvas");
    el.width = 1080;
    el.height = 480 + lines.length * 78;
    const ctx = el.getContext("2d")!;
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, el.width, el.height);
    const text = (s: string, y: number, size: number, color = "#f7f7f2") => {
      ctx.font = "bold " + size + "px Inter, sans-serif";
      ctx.fillStyle = color;
      ctx.fillText(s, 70, y, 940);
    };
    text("RALLY.", 112, 70, "#d4ff3f");
    text(g.name + " · " + when, 195, 35);
    lines.forEach((s, i) =>
      text(s, 300 + 78 * i, 54, i === o.winner ? "#d4ff3f" : undefined),
    );
    text(summary, el.height - 85, 48, "#d4ff3f");
    const a = document.createElement("a");
    a.href = el.toDataURL();
    a.download = "RALLY-" + m.id + ".png";
    a.click();
  }
  const action =
    ["bowling", "darts"].includes(g.kind) ||
    (g.kind === "tennis" && d.pointMode);
  return (
    <div className="stack narrow">
      <div>
        <small>{when}</small>
        <h1>{g.name}</h1>
      </div>
      <section className="panel stack">
        <h2>{summary}</h2>
        {x.sides.map((s, i) => (
          <div key={s.id}>
            <div className="between">
              <b>
                {g.kind === "chess" ? (i ? "Black · " : "White · ") : ""}
                {s.name}
              </b>
              <h2>{o.scores[i]}</h2>
            </div>
            <p>
              {[
                d.entries[i].label,
                d.entries[i].out ? "Eliminated" : "",
                d.entries[i].place ? "Place " + d.entries[i].place : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {s.players.map((t) => (
              <p key={t.id}>
                {d.mode === "Teams" ? t.name : ""}
                {d.playerStats[t.id] &&
                  " K/D/A " + d.playerStats[t.id].join("/")}
              </p>
            ))}
            {!!s.roster.length && (
              <details>
                <summary>Roster at match time</summary>
                <p>{s.roster.map((t) => t.name).join(", ")}</p>
              </details>
            )}
          </div>
        ))}
        <p>
          {[
            d.format,
            d.quick ? "Quick result" : "",
            m.court,
            m.duration
              ? Math.floor(m.duration / 60) + "m " + (m.duration % 60) + "s"
              : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {o.lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
        {!d.quick &&
          !action &&
          !["chess", "survival"].includes(g.kind) &&
          d.periods.map((r, j) => (
            <details key={j}>
              <summary>{r.label || g.period + " " + (j + 1)}</summary>
              {g.kind !== "tic" &&
                x.sides.map((s, i) => (
                  <p key={i}>
                    {s.name} ·{" "}
                    {g.fields
                      .map((t, f) => t + " " + r.values[i][f])
                      .join(" · ")}
                    {r.tie.some(Boolean) ? " · Tie-break " + r.tie[i] : ""}
                    {r.extra.some(Boolean) ? " · Extra " + r.extra[i] : ""}
                  </p>
                ))}
              {(r.decider >= 0 || g.kind === "tic") && (
                <p>{x.sides[r.decider]?.name || "Draw"}</p>
              )}
            </details>
          ))}
        {action && !!d.actions.length && (
          <details>
            <summary>Scoring log</summary>
            <p>
              {d.actions
                .map(
                  (a) =>
                    x.sides[a.side].name +
                    " " +
                    a.value +
                    (a.double ? " double" : ""),
                )
                .join(" · ")}
            </p>
          </details>
        )}
        <details>
          <summary>Rules · v{d.version}</summary>
          <p>
            {[
              d.best > 1 ? "Best of " + d.best : "",
              d.target ? "Target " + d.target : "",
              g.kind === "sets" && d.byTwo ? "Win by two" : "",
              g.kind === "kho" ? d.minutes + " minutes per turn" : "",
              g.kind === "cricket"
                ? d.overs +
                  " overs · " +
                  d.balls +
                  " balls · " +
                  d.wickets +
                  " wickets"
                : "",
              g.kind === "battle"
                ? "Points per kill " + d.kill + " · Placement " + d.placement
                : "",
              g.kind === "darts" ? d.legs + " legs per set" : "",
              g.kind === "tennis" && d.tiebreak ? "Tie-break" : "",
              ["custom", "party"].includes(g.kind) ? d.rule : "",
              x.custom ? "Steps " + x.custom.steps : "",
              d.rules,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </details>
        {m.notes && <p>{m.notes}</p>}
      </section>
      <div className="row">
        <button onClick={image}>Download card</button>
        {navigator.share && (
          <button
            onClick={() =>
              navigator
                .share({
                  text: ["RALLY. · " + g.name, when, ...lines, summary].join(
                    "\n",
                  ),
                })
                .catch((err) => {
                  if (err.name !== "AbortError") notify(errorText(err));
                })
            }
          >
            Share result
          </button>
        )}
        {c.share && <Share path={"public/" + c.share + "/matches/" + m.id} />}
      </div>
      {write && (
        <div className="row">
          <button onClick={() => go("record/" + m.id)}>Edit result</button>
          <button
            onClick={async () => {
              if (confirm("Archive this result? It will leave the standings."))
                try {
                  await save("archiveSport", {
                    id: m.id,
                    revision: x.revision,
                    mutation: uid(),
                  });
                  go(prefix + "matches");
                  notify("Match archived");
                } catch (e) {
                  notify(errorText(e));
                }
            }}
          >
            Archive
          </button>
        </div>
      )}
    </div>
  );
}
export function Breakdown({
  matches,
  id,
  player,
}: {
  matches: Match[];
  id: string;
  player: boolean;
}) {
  const totals = new Map<string, number>();
  function add(label: string, v: number) {
    totals.set(label, (totals.get(label) || 0) + v);
  }
  for (const m of matches) {
    const x = m.x;
    if (!x) continue;
    const d = x.sheet,
      g = spec(x);
    if (d.playerStats[id])
      d.playerStats[id].forEach((v, j) =>
        add(["Kills", "Deaths", "Assists"][j], v),
      );
    if ((player && d.mode === "Teams") || d.quick) continue;
    const i = x.sides.findIndex((v) => v.id === id);
    if (i < 0) continue;
    if (g.kind === "chess") {
      add("Moves", d.moves);
      if (x.outcome.winner === i) add(d.reason, 1);
    } else if (g.kind === "bowling") {
      add("Rolls", d.actions.filter((a) => a.side === i).length);
      totals.set(
        "Personal best",
        Math.max(totals.get("Personal best") || 0, x.outcome.scores[i]),
      );
    } else if (g.kind === "darts")
      add(
        "Checkouts",
        d.actions.filter((a) => a.side === i && a.double).length,
      );
    else if (g.kind === "battle") {
      add("Kills", d.periods[0].values[i][0]);
      add("First places", Number(d.periods[0].values[i][1] === 1));
    } else if (!["survival", "tic"].includes(g.kind) && !d.pointMode) {
      for (const r of d.periods) {
        r.values[i].forEach((v, j) => add(g.fields[j], v));
        if (["football", "handball"].includes(g.kind)) {
          add("Extra time", r.extra[i]);
          add("Shootout goals", r.tie[i]);
        }
      }
    }
  }
  return totals.size ? (
    <section className="panel stack">
      <h2>Detailed matches</h2>
      <div className="sport-grid">
        {Array.from(totals, ([name, total]) => (
          <div key={name}>
            <p>{name}</p>
            <h2>{total}</h2>
          </div>
        ))}
      </div>
    </section>
  ) : null;
}
