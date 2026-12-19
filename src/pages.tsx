import { Result, Breakdown } from "./Result";
import { ids, names, spec, winning } from "./game";
import { unit } from "./sports";
import { useState, useRef, lazy, Suspense } from "react";
import { DateTime as DT } from "luxon";
import {
  Plus,
  ArrowRight,
  CalendarDays,
  Users,
  UserRound,
  Swords,
  Activity,
  ChevronRight,
  ChevronLeft,
  Trophy,
  Download,
  Share2,
  ArrowUpRight,
  Radio,
} from "lucide-react";
import { useClub, Avatar, Share } from "./main";
import { cloud, go, errorText, uid, link } from "./api";
import { rank, score, type Entity, type Match } from "./game";
import { Picker } from "./record";
import { Shuttle } from "./Shuttle";
const Trend = lazy(() => import("./trend"));
const stamp = (s: string, z: string) => DT.fromISO(s).setZone(z);
const periods = [
  "Today",
  "Yesterday",
  "This week",
  "This month",
  "All time",
  "Custom",
];
function useRange(def = "All time") {
  const { today, c } = useClub();
  const [period, set] = useState(def),
    [from, start] = useState(today.startOf("month").toISODate()!),
    [to, end] = useState(today.toISODate()!);
  const yesterday = today.minus({ days: 1 });
  const matches = c.matches.filter((m) => {
    const date = stamp(m.played, c.timezone);
    switch (period) {
      case "Today":
        return date.hasSame(today, "day");
      case "Yesterday":
        return date.hasSame(yesterday, "day");
      case "This week":
        return date.hasSame(today, "week");
      case "This month":
        return date.hasSame(today, "month");
      case "Custom":
        return date.toISODate()! >= from && date.toISODate()! <= to;
      default:
        return true;
    }
  });
  const filter = (
    <div className="row">
      <label className="period">
        <CalendarDays />
        <select
          aria-label="Date range"
          value={period}
          onChange={(e) => set(e.target.value)}
        >
          {periods.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      {period === "Custom" && (
        <>
          <input
            aria-label="From"
            type="date"
            value={from}
            max={to}
            onChange={(e) => start(e.target.value)}
          />
          <input
            aria-label="To"
            type="date"
            value={to}
            min={from}
            onChange={(e) => end(e.target.value)}
          />
        </>
      )}
    </div>
  );
  return { matches, filter, period };
}
function RecordButton() {
  const { write } = useClub();
  return write ? (
    <button className="primary" onClick={() => go("record")}>
      <Plus />
      Record Match
    </button>
  ) : null;
}
function Stats({ values }: { values: [string, number | string][] }) {
  return (
    <div className="stats">
      {values.map(([label, value], i) => {
        const Icon = [Swords, Users, UserRound, Activity][i % 4];
        return (
          <div className="panel" key={label}>
            <span>
              <Icon />
              {label}
            </span>
            <strong>{value}</strong>
          </div>
        );
      })}
    </div>
  );
}
function Rows({ list, group = false }: { list: Match[]; group?: boolean }) {
  const { c, prefix, game } = useClub();
  return list.length ? (
    <>
      {list.map((m, i) => {
        const day = stamp(m.played, c.timezone),
          sc = score(m);
        return (
          <div key={m.id}>
            {group &&
              (!i ||
                !stamp(list[i - 1].played, c.timezone).hasSame(day, "day")) && (
                <small className="day">
                  {day.toFormat("cccc, d LLLL yyyy")}
                </small>
              )}
            <a href={"#/" + prefix + "matches/" + m.id} className="match">
              <time>
                {day.toFormat(group ? "h:mm a" : "d LLL · h:mm a")}
                {(!game || m.x) && " · " + (m.x ? spec(m.x).name : "Badminton")}
                {!m.winner ? " · Draw" : m.x ? " · " + winning(m) + " won" : ""}
              </time>
              {m.x && m.x.sides.length > 2 ? (
                <div className="col-span-4">
                  {m.x.sides.map((v, j) => (
                    <div className="between" key={v.id}>
                      <b className={m.winner === v.id ? "win" : ""}>{v.name}</b>
                      <strong>{m.x!.outcome.scores[j]}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <b className={m.a === m.winner ? "win" : ""}>{m.an}</b>
                  <strong>{sc.join(" – ")}</strong>
                  <b className={m.b === m.winner ? "win" : ""}>{m.bn}</b>
                  <ChevronRight />
                </>
              )}
            </a>
          </div>
        );
      })}
    </>
  ) : (
    <div className="empty">
      <Swords />
      <b>No matches yet</b>
      <p>Completed matches will appear here.</p>
    </div>
  );
}
export function Home() {
  const { c, today, admin, write, prefix, notify, game } = useClub();
  const { matches, filter, period } = useRange("Today");
  const teams = c.teams.filter((t) => !t.archived),
    individual = (matches[0]?.x?.sheet.mode || game?.mode) === "Players",
    top = rank(
      individual ? c.players.filter((t) => !t.archived) : teams,
      matches,
      individual,
    )
      .filter((t) => t.played)
      .slice(0, 3),
    latest = matches[0];
  const setup = teams.length < 2 && admin && !individual && !!game;
  return (
    <div className="stack dashboard">
      <div className="between">
        <div>
          <div className="date">{today.toFormat("cccc, d LLLL yyyy")}</div>
          <h1>Dashboard</h1>
        </div>
        <div className="row">
          <div className="desktop">{filter}</div>
          <button
            onClick={async () => {
              if (cloud && admin) {
                go("settings");
                return;
              }
              if (cloud && c.share) {
                const url = link("public/" + c.share);
                try {
                  await navigator.clipboard.writeText(url);
                  notify("Club link copied");
                } catch {
                  prompt("Copy club link", url);
                }
                return;
              }
              const report = [
                c.name,
                "Teams",
                ...c.teams.map(
                  (t) =>
                    t.name +
                    " — " +
                    c.players
                      .filter((p) => t.members.includes(p.id))
                      .map((p) => p.name)
                      .join(", "),
                ),
                "Match history",
                ...c.matches.map(
                  (m) =>
                    stamp(m.played, c.timezone).toFormat("dd LLL yyyy HH:mm") +
                    " · " +
                    (m.x ? spec(m.x).name : "Badminton") +
                    " · " +
                    names(m).join(" vs ") +
                    " · " +
                    (m.x
                      ? m.x.outcome.scores.join("–") + " · " + winning(m)
                      : m.games.map((g) => g.join("–")).join(" / ")),
                ),
              ].join("\n");
              try {
                if (navigator.share)
                  await navigator.share({ title: c.name, text: report });
                else {
                  download(
                    new Blob([report], { type: "text/plain" }),
                    "RALLY-club.txt",
                  );
                  notify("Club report downloaded. Send it to your teammates.");
                }
              } catch (e) {
                if (!(e instanceof DOMException && e.name === "AbortError"))
                  notify(errorText(e));
              }
            }}
          >
            <Share2 />
            {cloud ? "Share club" : "Share club report"}
          </button>
          <RecordButton />
        </div>
      </div>
      <div className="mobile">{filter}</div>
      <section className="hero">
        <div className="court" />
        <Shuttle />
        <div className="relative">
          <small>
            <i />
            {latest
              ? "Latest result"
              : setup
                ? "Getting started"
                : "Match centre"}
          </small>
          {latest ? (
            <>
              <h2>
                {latest.x && latest.x.sides.length > 2 ? (
                  winning(latest)
                ) : (
                  <>
                    {latest.an} <em>{score(latest).join("–")}</em> {latest.bn}
                  </>
                )}
              </h2>
              <p>
                {latest.x ? (
                  [
                    spec(latest.x).name,
                    latest.winner ? winning(latest) + " won" : "Draw",
                    latest.x.outcome.summary,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                ) : (
                  <>
                    {latest.winner === latest.a ? latest.an : latest.bn} won by{" "}
                    {latest.margin}{" "}
                    {latest.best
                      ? latest.margin === 1
                        ? "game"
                        : "games"
                      : latest.margin === 1
                        ? "point"
                        : "points"}
                  </>
                )}
              </p>
              <button onClick={() => go(prefix + "matches/" + latest.id)}>
                View result <ArrowUpRight />
              </button>
            </>
          ) : (
            <>
              <h2>{setup ? "Ready to rally?" : "Court is open."}</h2>
              <p>
                {setup
                  ? teams.length
                    ? "Add one more team to start playing."
                    : "Create your first team to get started."
                  : "No results for this period."}
              </p>
              <button
                onClick={() =>
                  go(setup ? "teams/add" : write ? "live" : prefix + "matches")
                }
              >
                {setup ? (
                  <>
                    <Plus />
                    {teams.length ? "Add team" : "Create team"}
                  </>
                ) : write ? (
                  <>
                    <Radio />
                    Live scoreboard
                  </>
                ) : (
                  "Match history"
                )}
              </button>
            </>
          )}
        </div>
      </section>
      <Stats
        values={[
          [
            period === "Today" ? "Matches today" : "Matches in range",
            matches.length,
          ],
          ["Active teams", teams.length],
          ["Active players", c.players.filter((x) => !x.archived).length],
          ["Total matches", c.matches.length],
        ]}
      />
      <div className="split">
        <section className="panel">
          <div className="between">
            <h2>Recent matches</h2>
            <a className="more" href={"#/" + prefix + "matches"}>
              View all <ArrowRight />
            </a>
          </div>
          <Rows list={matches.slice(0, 5)} />
        </section>
        <section className="panel">
          <div className="between">
            <h2>Top {individual ? "players" : "teams"}</h2>
            <a className="more" href={"#/" + prefix + "rankings"}>
              Rankings <ArrowRight />
            </a>
          </div>
          {top.length ? (
            top.map((t, i) => (
              <a
                className="line"
                key={t.id}
                href={
                  "#/" + prefix + (individual ? "players/" : "teams/") + t.id
                }
              >
                {i + 1}
                <Avatar item={t} />
                <b>{t.name}</b>
                <span className="ml-auto">
                  {t.wins} W · {t.streak} streak
                </span>
              </a>
            ))
          ) : (
            <div className="empty">
              <Trophy />
              <b>No rankings yet</b>
              <p>
                Play a match to rank your {individual ? "players" : "teams"}.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
function EntityForm({
  item,
  player,
  close,
}: {
  item?: Entity;
  player: boolean;
  close: () => void;
}) {
  const { c, save, notify } = useClub();
  const [members, update] = useState(
    player
      ? c.teams
          .filter((t) => item && t.members.includes(item.id))
          .map((t) => t.id)
      : item?.members || [],
  );
  const [names, setNames] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState("");
  const [problem, report] = useState("");
  const [busy, wait] = useState(false),
    [photo, setPhoto] = useState(item?.photo || "");
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <dialog
      ref={(el) => {
        dialog.current = el;
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          wait(true);
          try {
            await save(player ? "player" : "team", {
              id: item?.id || uid(),
              ...Object.fromEntries(data),
              photo,
              members,
              roster: player
                ? []
                : [
                    ...members
                      .filter((id) => names[id] !== undefined)
                      .map((id) => ({ id, name: names[id].trim() })),
                    ...extra
                      .split(/[,\n]/)
                      .map((name) => name.trim())
                      .filter(Boolean)
                      .map((name) => ({ id: uid(), name, fresh: true })),
                  ],
              archived: data.has("archived"),
            });
            notify(
              item ? "Changes saved" : player ? "Player added" : "Team created",
            );
            close();
          } catch (e) {
            report(errorText(e));
            wait(false);
          }
        }}
      >
        {problem && <p role="alert">{problem}</p>}
        <h2>
          {item ? "Edit" : "Add"} {player ? "player" : "team"}
        </h2>
        <label>
          Name
          <input
            autoFocus
            name="name"
            defaultValue={item?.name}
            required
            maxLength={80}
            pattern=".*\S.*"
          />
        </label>
        {player ? (
          <label>
            Profile photo
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const img = await createImageBitmap(f),
                    canvas = document.createElement("canvas");
                  canvas.width = canvas.height = 144;
                  const s = Math.min(img.width, img.height);
                  canvas
                    .getContext("2d")!
                    .drawImage(
                      img,
                      (img.width - s) / 2,
                      (img.height - s) / 2,
                      s,
                      s,
                      0,
                      0,
                      144,
                      144,
                    );
                  setPhoto(canvas.toDataURL("image/jpeg", 0.8));
                } catch {
                  notify("Choose another image");
                }
              }}
            />
          </label>
        ) : (
          <div className="row">
            <label>
              Initials
              <input
                maxLength={4}
                name="initials"
                defaultValue={item?.initials}
              />
            </label>
            <label>
              Color
              <input
                type="color"
                name="color"
                defaultValue={item?.color || "#d4ff3f"}
              />
            </label>
          </div>
        )}
        <label>{player ? "Teams" : "Players"}</label>
        <Picker
          items={(player ? c.teams : c.players).filter((t) => !t.archived)}
          selected={members}
          update={update}
        />
        {!player && (
          <>
            <label>
              Add new player names
              <textarea
                placeholder="One name per line, or separated by commas"
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
              />
            </label>
            {members.map((id) => (
              <div className="row" key={id}>
                <label className="grow">
                  Player name
                  <input
                    required
                    maxLength={80}
                    value={
                      names[id] ??
                      c.players.find((p) => p.id === id)?.name ??
                      ""
                    }
                    onChange={(e) =>
                      setNames({ ...names, [id]: e.target.value })
                    }
                  />
                </label>
                <button
                  type="button"
                  onClick={() => update(members.filter((p) => p !== id))}
                >
                  Remove
                </button>
              </div>
            ))}
          </>
        )}
        {item && (
          <label className="row">
            <input
              type="checkbox"
              name="archived"
              defaultChecked={item.archived}
            />
            Archived
          </label>
        )}
        <div className="row">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary grow" disabled={busy}>
            Save {player ? "player" : "team"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
export function Directory({
  player = false,
  add = false,
}: {
  player?: boolean;
  add?: boolean;
}) {
  const { c, admin, prefix } = useClub();
  const [open, show] = useState(add),
    [q, search] = useState("");
  const title = player ? "Players" : "Teams",
    items = (player ? c.players : c.teams).filter((x) =>
      x.name.toLowerCase().includes(q.toLowerCase()),
    );
  return (
    <div className="stack">
      <div className="between">
        <h1>{title}</h1>
        {admin && (
          <button className="primary" onClick={() => show(true)}>
            <Plus />
            Add {player ? "player" : "team"}
          </button>
        )}
      </div>
      <div className="row">
        <input
          className="grow"
          placeholder={"Search " + title.toLowerCase()}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <button onClick={() => go(prefix + (player ? "teams" : "players"))}>
          {player ? "Teams" : "Players"}
          <ArrowRight />
        </button>
      </div>
      <div className="panel">
        {items.map((t) => (
          <a
            key={t.id}
            href={"#/" + prefix + title.toLowerCase() + "/" + t.id}
            className="line"
          >
            <Avatar item={t} />
            <b>{t.name}</b>
            <span className="ml-auto">
              {t.archived
                ? "Archived"
                : player
                  ? c.teams
                      .filter((x) => x.members.includes(t.id))
                      .map((x) => x.name)
                      .join(", ")
                  : t.members.length + " members"}
            </span>
            <ChevronRight />
          </a>
        ))}
        {!items.length && (
          <div className="empty">
            <Users />
            No {title.toLowerCase()} {q ? "found" : "yet"}
          </div>
        )}
      </div>
      {open && admin && (
        <EntityForm
          player={player}
          close={() => {
            show(false);
            if (add) go("teams");
          }}
        />
      )}
    </div>
  );
}
export function Profile({
  id,
  player = false,
}: {
  id: string;
  player?: boolean;
}) {
  const { c, admin, prefix, game } = useClub();
  const [open, show] = useState(false);
  const matches = c.matches.filter((m) =>
    player ? m.people.some((x) => x.player === id) : ids(m).includes(id),
  );
  const t = rank(player ? c.players : c.teams, matches, player).find(
    (x) => x.id === id,
  );
  if (!t) return <p>Profile unavailable</p>;
  const related = player
    ? c.teams.filter((v) => v.members.includes(id))
    : c.players.filter((v) => t.members.includes(v.id));
  return (
    <div className="stack">
      <div className="between">
        <h1>{t.name}</h1>
        {admin && (
          <button onClick={() => show(true)}>
            Edit {player ? "player" : "team"}
          </button>
        )}
      </div>
      <p>
        {t.archived ? "Archived" : "Active"} · Added{" "}
        {stamp(t.created_at, c.timezone).toFormat("d LLL yyyy")}
      </p>
      <div className="row">
        {related.length} {player ? "teams" : "members"}
        {related.map((v) => (
          <a
            className="line"
            key={v.id}
            href={"#/" + prefix + (player ? "teams/" : "players/") + v.id}
          >
            <Avatar item={v} />
            {v.name}
          </a>
        ))}
      </div>
      <Stats
        values={[
          ["Matches", t.played],
          ["Wins", t.wins],
          ["Losses", t.losses],
          ["Win rate", t.rate.toFixed(1) + "%"],
        ]}
      />
      {(game?.kind !== "badminton" || player) && (
        <p>
          {t.draws} draws · Streak {t.streak} · Best {t.longest}
          {game &&
          game.kind !== "badminton" &&
          (!player || matches.some((m) => m.x?.sheet.mode === "Players"))
            ? " · " + unit(game) + " " + t.pf
            : ""}
        </p>
      )}
      {game && <Breakdown matches={matches} id={id} player={player} />}
      {!player && (
        <>
          {game && !game.multi && (
            <Stats
              values={[
                ["Scored", t.pf],
                ["Conceded", t.pa],
                ["Difference", t.diff],
                ["Streak / best", t.streak + " / " + t.longest],
              ]}
            />
          )}
          <section className="panel">
            <h2>Against other teams</h2>
            {rank(
              c.teams,
              matches.filter((m) => ids(m).length === 2),
            )
              .filter((v) => v.played && v.id !== id)
              .map((v) => (
                <div key={v.id} className="line">
                  {v.name}
                  <b className="ml-auto">
                    {v.losses} W · {v.wins} L · {v.draws} D
                  </b>
                </div>
              ))}
          </section>
        </>
      )}
      <section className="panel">
        <h2>Match history</h2>
        <Rows list={matches} group />
      </section>
      {open && (
        <EntityForm item={t} player={player} close={() => show(false)} />
      )}
    </div>
  );
}
function download(data: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function csv(list: Match[]) {
  const rows = [
    [
      "ID",
      "UTC",
      "Team A",
      "Team B",
      "A players",
      "B players",
      "Format",
      "Best of three",
      "Standard",
      "Games",
      "Winner",
      "Margin",
      "Seconds",
      "Court",
      "Notes",
      "Creator",
      "Created",
      "Updated",
      "Game",
      "Competitors",
      "Scores",
      "Details",
    ],
    ...list.map((m) => [
      m.id,
      m.played,
      m.an,
      m.bn,
      ...["a", "b"].map((s) =>
        m.people
          .filter((p) => p.side === s)
          .map((p) => p.name)
          .join(", "),
      ),
      m.format,
      m.x ? m.x.sheet.best === 3 : m.best,
      m.x ? "" : m.standard,
      m.x
        ? m.x.outcome.scores.join("-")
        : m.games.map((g) => g.join("-")).join(" / "),
      winning(m),
      m.x ? m.x.outcome.summary : m.margin,
      m.duration,
      m.court,
      m.notes,
      m.creator,
      m.created_at,
      m.updated_at,
      m.x ? spec(m.x).name : "Badminton",
      names(m).join(" / "),
      m.x?.outcome.scores.join(" / "),
      m.x ? JSON.stringify(m.x) : "",
    ]),
  ];
  download(
    new Blob(
      [
        "\ufeff" +
          rows
            .map((row) =>
              row
                .map(
                  (v) =>
                    '"' +
                    String(v ?? "")
                      .replace(/^(?=\s*[=+@-])/, "'")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(","),
            )
            .join("\r\n"),
      ],
      { type: "text/csv" },
    ),
    "rally.csv",
  );
}
export function History() {
  const { c, all } = useClub(),
    { matches, filter } = useRange();
  const [q, search] = useState(""),
    [player, choose] = useState(""),
    [team, teamFilter] = useState(""),
    [winner, pick] = useState(""),
    [asc, sort] = useState(false);
  const list = matches.filter(
    (m) =>
      (!team || ids(m).includes(team)) &&
      names(m).join(" ").toLowerCase().includes(q.toLowerCase()) &&
      (!winner || (winner === "draw" ? !m.winner : m.winner === winner)) &&
      (!player || m.people.some((p) => p.player === player)),
  );
  if (asc) list.reverse();
  return (
    <div className="stack">
      <div className="between">
        <h1>Matches</h1>
        <RecordButton />
      </div>
      <div className="row">
        <input
          placeholder="Search competitors"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        {filter}
        <select
          aria-label="Player"
          value={player}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All players</option>
          {c.players.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Team"
          value={team}
          onChange={(e) => teamFilter(e.target.value)}
        >
          <option value="">All teams</option>
          {c.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Winner"
          value={winner}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">All results</option>
          <option value="draw">Draw</option>
          {[...c.teams, ...c.players].map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <button onClick={() => sort(!asc)}>
          {asc ? "Oldest" : "Newest"} first
        </button>
      </div>
      <section className="panel">
        <Rows list={list} group />
      </section>
      <div className="row">
        <button onClick={() => csv(list)}>
          <Download />
          Filtered CSV
        </button>
        <button
          onClick={() =>
            download(
              new Blob(
                [
                  JSON.stringify(
                    {
                      name: c.name,
                      id: c.id,
                      timezone: c.timezone,
                      teams: c.teams,
                      players: c.players,
                      matches: all,
                      customs: c.customs,
                    },
                    null,
                    2,
                  ),
                ],
                { type: "application/json" },
              ),
              "rally.json",
            )
          }
        >
          <Download />
          Club JSON
        </button>
      </div>
    </div>
  );
}
export function Detail({ id }: { id: string }) {
  const { c, write, save, notify, all } = useClub();
  const m = all.find((x) => x.id === id);
  if (!m) return <p>Match unavailable</p>;
  if (m.x) return <Result m={m} />;
  const when = stamp(m.played, c.timezone).toFormat("ccc, d LLL yyyy · h:mm a"),
    summary =
      (m.a === m.winner ? m.an : m.bn) +
      " won by " +
      m.margin +
      (m.best
        ? m.margin === 1
          ? " game"
          : " games"
        : m.margin === 1
          ? " point"
          : " points");
  function card(share: boolean) {
    const el = document.createElement("canvas");
    el.width = 1080;
    el.height = 900;
    const ctx = el.getContext("2d")!;
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, 1080, 900);
    ctx.fillStyle = "#d4ff3f";
    ctx.font = "italic 1000 88px Inter Variable";
    ctx.fillText("RALLY.", 60, 125);
    ctx.fillStyle = "white";
    ctx.font = "36px Inter Variable";
    ctx.fillText(when, 60, 210);
    [m!.an, m!.bn].forEach((v, i) => {
      ctx.fillStyle = m!.winner === (i ? m!.b : m!.a) ? "#d4ff3f" : "white";
      ctx.font = "bold 82px Inter Variable";
      ctx.fillText(v, 60, 400 + i * 175, 700);
      ctx.font = "bold 130px Inter Variable";
      ctx.fillText(String(score(m!)[i]), 815, 400 + i * 175, 210);
    });
    ctx.font = "44px Inter Variable";
    ctx.fillStyle = "white";
    ctx.fillText(m!.games.map((g) => g.join("–")).join("   "), 60, 715);
    ctx.fillText(summary, 60, 825, 960);
    el.toBlob((b) => {
      if (!b) return;
      const files = [new File([b], "RALLY.png", { type: "image/png" })];
      if (share && navigator.canShare?.({ files }))
        navigator.share({ files }).catch(() => {});
      else download(b, "RALLY.png");
    });
  }
  return (
    <div className="stack narrow">
      <h1>Match result</h1>
      <div className="panel stack">
        <p>
          {when} · {m.format} · {m.standard ? "Standard" : "Custom"} {m.court}
        </p>
        {[m.an, m.bn].map((name, i) => (
          <div key={i} className="between">
            <div>
              <h2>{name}</h2>
              {m.people
                .filter((p) => p.side === (i ? "b" : "a"))
                .map((p) => p.name)
                .join(", ")}
            </div>
            <h1>{score(m)[i]}</h1>
          </div>
        ))}
        <div className="won">{summary}</div>
        <b>{m.games.map((g) => g.join(" – ")).join(" / ")}</b>
        <p>
          {m.duration != null && m.duration + " seconds · "}
          {m.notes}
        </p>
        <details>
          <summary>Record details</summary>ID {m.id}
          <br />
          {m.creator && "Creator " + m.creator}
          <br />
          Created{" "}
          {stamp(m.created_at, c.timezone).toLocaleString(DT.DATETIME_MED)}
          <br />
          Updated{" "}
          {stamp(m.updated_at, c.timezone).toLocaleString(DT.DATETIME_MED)}
        </details>
        <div className="row">
          <button onClick={() => card(false)}>
            <Download />
            Result card
          </button>
          <button onClick={() => card(true)}>
            <Share2 />
            Share image
          </button>
          {c.share && <Share path={"public/" + c.share + "/matches/" + id} />}
        </div>
      </div>
      {write && (
        <div className="row">
          <button onClick={() => go("record/" + id)}>Edit match</button>
          <button
            onClick={async () => {
              if (confirm("Archive this match and remove it from rankings?"))
                try {
                  await save("archive", { id, updated_at: m.updated_at });
                  go("matches");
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
export function Journal() {
  const { today, c, game } = useClub(),
    [day, set] = useState(today);
  const first = day.startOf("month"),
    dates = new Set(
      c.matches.map((m) => stamp(m.played, c.timezone).toISODate()),
    ),
    list = c.matches.filter((m) =>
      stamp(m.played, c.timezone).hasSame(day, "day"),
    );
  const individual = list[0]?.x?.sheet.mode === "Players";
  const leaders = rank(individual ? c.players : c.teams, list, individual);
  const points = list.reduce(
    (s, m) =>
      s +
      (m.x
        ? m.x.outcome.scores.reduce((a, b) => a + b, 0)
        : m.games.reduce((a, g) => a + g[0] + g[1], 0)),
    0,
  );
  return (
    <div className="stack narrow">
      <h1>Calendar</h1>
      <section className="panel stack">
        <div className="between">
          <button
            aria-label="Previous month"
            onClick={() => set(day.minus({ months: 1 }))}
          >
            <ChevronLeft />
          </button>
          <h2>{day.toFormat("LLLL yyyy")}</h2>
          <button
            aria-label="Next month"
            onClick={() => set(day.plus({ months: 1 }))}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="calendar">
          {"MTWTFSS".split("").map((s, i) => (
            <small key={i}>{s}</small>
          ))}
          {Array.from({ length: first.weekday - 1 }, (_, i) => (
            <span key={i} />
          ))}
          {Array.from({ length: first.daysInMonth! }, (_, i) => {
            const date = first.plus({ days: i });
            return (
              <button
                key={"d" + i}
                className={
                  (day.day === i + 1 ? "chosen " : "") +
                  (dates.has(date.toISODate()) ? "dot" : "")
                }
                onClick={() => set(date)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <div className="between">
          <button
            aria-label="Previous day"
            onClick={() => set(day.minus({ days: 1 }))}
          >
            <ChevronLeft />
          </button>
          <input
            aria-label="Journal date"
            type="date"
            value={day.toISODate()!}
            onChange={(e) => {
              if (e.target.value)
                set(DT.fromISO(e.target.value, { zone: c.timezone }));
            }}
          />
          <button
            aria-label="Next day"
            onClick={() => set(day.plus({ days: 1 }))}
          >
            <ChevronRight />
          </button>
        </div>
      </section>
      <section className="panel">
        <h2>
          {list.length} matches{" "}
          {game && " · " + points + " " + unit(game).toLowerCase()}
        </h2>
        {list.length > 0 && <p>Top · {leaders.find((t) => t.played)?.name}</p>}
        <Rows list={list} />
      </section>
    </div>
  );
}
export function Rankings() {
  const { c, prefix, game } = useClub(),
    { matches, filter } = useRange();
  const [choice, mode] = useState<boolean>();
  const player =
    choice ?? (matches[0]?.x?.sheet.mode || game?.mode) === "Players";
  const metrics = {
    wins: "Wins",
    played: "Matches",
    losses: "Losses",
    draws: "Draws",
    rate: "Win %",
    streak: "Current streak",
    longest: "Longest streak",
    ...(game && (!player || matches.some((m) => m.x?.sheet.mode === "Players"))
      ? {
          pf: unit(game),
          ...(!game.multi && !player
            ? { pa: "Against", diff: "Difference" }
            : {}),
        }
      : {}),
  };
  const [sort, order] = useState<keyof typeof metrics>("wins");
  const metric = sort in metrics ? sort : "wins";
  const list = rank(player ? c.players : c.teams, matches, player)
    .filter((t) => !t.archived)
    .sort((a, b) => b[metric] - a[metric]);
  const pairs = new Map<string, number>();
  for (const m of matches) {
    if (ids(m).length !== 2) continue;
    const key = [m.a, m.b].sort().join(":");
    pairs.set(key, (pairs.get(key) || 0) + 1);
  }
  const pair = [...pairs].sort((a, b) => b[1] - a[1])[0];
  return (
    <div className="stack">
      <div className="between">
        <h1>Rankings</h1>
        {filter}
      </div>
      <div className="row">
        <button className={!player ? "chosen" : ""} onClick={() => mode(false)}>
          Teams
        </button>
        <button
          className={player ? "chosen" : ""}
          onClick={() => {
            mode(true);
            order("wins");
          }}
        >
          Players
        </button>
        <select
          aria-label="Rank by"
          value={metric}
          onChange={(e) => order(e.target.value as keyof typeof metrics)}
        >
          {Object.entries(metrics).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="panel">
        {!list.length && <p>No active entries yet</p>}
        {list.map((t, i) => (
          <a
            className="standing"
            key={t.id}
            href={"#/" + prefix + (player ? "players/" : "teams/") + t.id}
          >
            <div className="line">
              <strong>{i + 1}</strong>
              <Avatar item={t} />
              <b>{t.name}</b>
              <span className="ml-auto">{t.form.join(" ")}</span>
            </div>
            <div className="row">
              {Object.entries(metrics).map(([key, v]) => (
                <span key={key}>
                  {v} <b>{+t[key as keyof typeof metrics].toFixed(1)}</b>
                </span>
              ))}
            </div>
          </a>
        ))}
      </div>
      {pair && (
        <div className="panel stack">
          <h2>Most played</h2>
          <p>
            {pair[0]
              .split(":")
              .map(
                (id) =>
                  [...c.teams, ...c.players].find((t) => t.id === id)?.name,
              )
              .join(" vs ")}{" "}
            · {pair[1]} matches
          </p>
          {game?.id === "badminton" && (
            <p>
              Biggest margin ·{" "}
              {Math.max(
                0,
                ...matches.filter((m) => !m.best).map((m) => m.margin),
              )}{" "}
              points (single game) ·{" "}
              {Math.max(
                0,
                ...matches.filter((m) => m.best).map((m) => m.margin),
              )}{" "}
              games (series)
            </p>
          )}
          <button onClick={() => go(prefix + "compare")}>
            Head-to-head <ArrowRight />
          </button>
        </div>
      )}
    </div>
  );
}
export function Compare() {
  const { c, game } = useClub(),
    { filter, matches } = useRange();
  const pool = [...c.teams, ...c.players];
  if (game?.mode === "Players") pool.unshift(...pool.splice(c.teams.length));
  const [left, setA] = useState<string>(),
    [right, setB] = useState<string>();
  const a = left ?? pool.find((t) => t.id !== right)?.id ?? "";
  const b = right ?? pool.find((t) => t.id !== a)?.id ?? "";
  const list = matches.filter(
    (m) =>
      ids(m).length === 2 && [m.a, m.b].includes(a) && [m.a, m.b].includes(b),
  );
  const wins = list.filter((m) => m.winner === a).length;
  return (
    <div className="stack">
      <h1>Head-to-head</h1>
      {filter}
      {pool.length < 2 ? (
        <p>Add two competitors to compare their results.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {[a, b].map((v, i) => (
              <select
                aria-label={"Team " + (i + 1)}
                key={i}
                value={v}
                onChange={(e) => (i ? setB : setA)(e.target.value)}
              >
                {pool.map((t) => (
                  <option
                    key={t.id}
                    disabled={t.id === (i ? a : b)}
                    value={t.id}
                  >
                    {t.name}
                  </option>
                ))}
              </select>
            ))}
          </div>
          <section className="panel stack">
            <h1 className="text-center">
              {wins} – {list.filter((m) => m.winner === b).length}
            </h1>
            <p>{list.filter((m) => !m.winner).length} draws</p>
            {!!list.length && (
              <Suspense>
                <Trend list={list} a={a} />
              </Suspense>
            )}
            <Rows list={list} group />
          </section>
        </>
      )}
    </div>
  );
}
