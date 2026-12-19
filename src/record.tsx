import { useState, useEffect, useRef } from "react";
import {
  Check,
  Maximize,
  Undo2,
  RotateCcw,
  Plus,
  Radio,
  Timer,
} from "lucide-react";
import { motion } from "framer-motion";
import { DateTime as DT } from "luxon";
import { type Game, type Entity, result, tally, valid } from "./game";
import { go, get, put, uid, errorText } from "./api";
import { commit } from "./submit";
import { useClub } from "./main";
export function Picker({
  items,
  selected,
  update,
  exclude = [],
}: {
  items: Entity[];
  selected: string[];
  update: (ids: string[]) => void;
  exclude?: string[];
}) {
  const [q, search] = useState("");
  return (
    <div className="stack">
      {items.length > 6 && (
        <input
          placeholder="Search names"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <div className="row">
        {items
          .filter(
            (t) =>
              !exclude.includes(t.id) &&
              t.name.toLowerCase().includes(q.toLowerCase()),
          )
          .map((t) => (
            <button
              type="button"
              className={selected.includes(t.id) ? "chosen" : ""}
              aria-pressed={selected.includes(t.id)}
              key={t.id}
              onClick={() =>
                update(
                  selected.includes(t.id)
                    ? selected.filter((x) => x !== t.id)
                    : [...selected, t.id],
                )
              }
            >
              {t.name}
            </button>
          ))}
      </div>
    </div>
  );
}
export function RecordMatch({
  id,
  live = false,
}: {
  id?: string;
  live?: boolean;
}) {
  const { c, user, today, save, notify, admin } = useClub();
  const old = c.matches.find((m) => m.id === id),
    key = ["draft", user, c.id, id || live].join(":");
  const active = c.teams.filter((t) => !t.archived);
  const fresh = () => ({
    mutation: uid(),
    id: old?.id || uid(),
    updated_at: old?.updated_at,
    a: old?.a || (active.length === 2 ? active[0].id : ""),
    b: old?.b || (active.length === 2 ? active[1].id : ""),
    pa: old?.people.filter((p) => p.side === "a").map((p) => p.player) || [],
    pb: old?.people.filter((p) => p.side === "b").map((p) => p.player) || [],
    format: old?.format || "Casual",
    standard: old?.standard ?? live,
    best: old?.best || false,
    date: (old ? DT.fromISO(old.played).setZone(c.timezone) : today).toFormat(
      "yyyy-MM-dd'T'HH:mm",
    ),
    court: old?.court || "",
    notes: old?.notes || "",
    games: old?.games || ([live ? [0, 0] : [-1, -1]] as Game[]),
    start: 0,
    stop: 0,
    target: 11,
    points: [] as number[],
    pending: false,
  });
  const [d, set] = useState<ReturnType<typeof fresh>>(() =>
    get(key) ? JSON.parse(get(key)) : fresh(),
  );
  const [failure, report] = useState("");

  const [query, searchTeam] = useState("");
  const [busy, wait] = useState(false),
    [done, finish] = useState(""),
    [time, tick] = useState(Date.now()),
    lock = useRef(false);
  function patch(o: Partial<ReturnType<typeof fresh>>) {
    if (lock.current && !o.pending) return;
    const next = {
      ...d,
      ...o,
      ...(d.pending && !o.pending ? { mutation: uid(), pending: false } : {}),
    };
    set(next);
    try {
      put(key, JSON.stringify(next));
    } catch {
      notify("Device storage full. Draft recovery unavailable.");
    }
  }
  useEffect(() => {
    if (!live || !d.start || d.stop) return;
    const t = setInterval(() => tick(Date.now()), 1000);
    let wake: WakeLockSentinel | undefined,
      closed = false;
    navigator.wakeLock
      ?.request("screen")
      .then((v) => {
        if (closed) v.release();
        else wake = v;
      })
      .catch(() => {});
    return () => {
      closed = true;
      clearInterval(t);
      wake?.release();
    };
  }, [d.start, d.stop]);
  const teams = c.teams.filter(
    (t) => !t.archived || [old?.a, old?.b].includes(t.id),
  );
  if (done)
    return (
      <div className="panel stack gate">
        <Check size={36} />
        <h1>Match saved</h1>
        <button
          className="primary"
          onClick={() => {
            if (id) go("record");
            else {
              set({
                ...fresh(),
                a: d.a,
                b: d.b,
                pa: d.pa,
                pb: d.pb,
                format: d.format,
                best: d.best,
                standard: d.standard,
                date: DT.now()
                  .setZone(c.timezone)
                  .toFormat("yyyy-MM-dd'T'HH:mm"),
              });
              finish("");
            }
          }}
        >
          Record another match
        </button>
        <button onClick={() => go("matches/" + done)}>View result</button>
      </div>
    );
  if (id && !old) return <p>Match unavailable</p>;
  if (teams.length < 2)
    return (
      <div className="panel stack">
        <h1>Record match</h1>
        <p>Two active teams are needed to play.</p>
        <button
          className="primary"
          onClick={() => go(admin ? "teams/add" : "teams")}
        >
          {admin ? "Create team" : "View teams"}
        </button>
      </div>
    );
  const games = d.games,
    last = games.at(-1)!,
    winner = result(games, d.best, d.standard),
    duration = d.start
      ? Math.max(0, Math.floor(((d.stop || time) - d.start) / 1000))
      : old?.duration;
  const name = (s: "a" | "b") => teams.find((t) => t.id === d[s])?.name;
  const canPlay = d.a && d.b && d.a !== d.b;
  const running = live && !!d.start;
  function advance(points: number[]) {
    const scores: Game[] = [[0, 0]];
    let stopped = false;
    for (const side of points) {
      const pair = scores.at(-1)!;
      pair[side]++;
      if (d.standard ? valid(pair) : Math.max(...pair) >= d.target) {
        if (result(scores, d.best, d.standard)) stopped = true;
        else scores.push([0, 0]);
      }
    }
    patch({ games: scores, points, stop: stopped ? Date.now() : 0 });
  }
  async function submit() {
    if (lock.current || !canPlay || !winner || (live && !d.stop)) return;
    lock.current = true;
    wait(true);
    try {
      const played = DT.fromISO(d.date, { zone: c.timezone });
      if (!played.isValid) throw Error("Check date and time");
      await commit(
        { ...d, played: played.toUTC().toISO(), duration },
        (payload) => save("save", payload),
        (payload) => put(key, JSON.stringify(payload)),
        () => localStorage.removeItem(key),
      );
      finish(d.id);
      window.scrollTo(0, 0);
    } catch (e) {
      report(errorText(e));
      patch({ pending: true });
      notify(errorText(e));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <div className="stack narrow">
      <div className="between">
        <h1>{live ? "Live scoreboard" : id ? "Edit match" : "Record match"}</h1>
        {!id && !running && (
          <button onClick={() => go(live ? "record" : "live")}>
            <Radio />
            {live ? "Quick entry" : "Live scoring"}
          </button>
        )}
      </div>
      {d.pending && (
        <p className="notice">
          Pending sync · {failure || "Review this draft and retry saving."}
        </p>
      )}
      {!live && (!canPlay || !winner) && (
        <p>
          {!canPlay
            ? "Select two teams to record a result."
            : d.best
              ? "Enter completed games until one side has two wins."
              : "Enter both final scores to save this match."}
        </p>
      )}
      {running && (
        <div className="between">
          <span className="row">
            <Timer />
            {Math.floor(duration! / 60)}:
            {String(duration! % 60).padStart(2, "0")} · Game {games.length}
          </span>
          <button
            aria-label="Fullscreen"
            onClick={() => {
              (document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen?.()
              )?.catch(() => notify("Fullscreen unavailable"));
            }}
          >
            <Maximize />
          </button>
        </div>
      )}
      <div className="panel stack">
        {teams.length > 6 && !running && (
          <input
            placeholder="Filter team names"
            value={query}
            onChange={(e) => searchTeam(e.target.value)}
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          {(["a", "b"] as const).map((s, i) => {
            const opponent = s === "a" ? "b" : "a",
              team = teams.find((t) => t.id === d[s]);
            const people = c.players
              .filter(
                (p) =>
                  !p.archived || old?.people.some((x) => x.player === p.id),
              )
              .sort(
                (a, b) =>
                  Number(team?.members.includes(b.id)) -
                  Number(team?.members.includes(a.id)),
              );
            return (
              <div className="stack" key={s}>
                <label>
                  Team {s.toUpperCase()}
                  <select
                    disabled={running}
                    value={d[s]}
                    onChange={(e) => {
                      searchTeam("");
                      patch({ [s]: e.target.value, ["p" + s]: [] });
                    }}
                  >
                    <option value="">Select team</option>
                    {teams
                      .filter(
                        (t) =>
                          t.id === d[s] ||
                          t.name.toLowerCase().includes(query.toLowerCase()),
                      )
                      .map((t) => (
                        <option
                          key={t.id}
                          disabled={d[opponent] === t.id}
                          value={t.id}
                        >
                          {t.name}
                        </option>
                      ))}
                  </select>
                </label>
                {running && (
                  <button
                    className="point"
                    disabled={!!d.stop}
                    onClick={() => {
                      navigator.vibrate?.(12);
                      advance([...d.points, i]);
                    }}
                  >
                    <motion.b
                      key={last[i]}
                      initial={{ scale: 0.85 }}
                      animate={{ scale: 1 }}
                    >
                      {last[i]}
                    </motion.b>
                    +1
                  </button>
                )}
                {team && people.length > 0 && (
                  <details
                    open={d[s === "a" ? "pa" : "pb"].length > 0 || undefined}
                  >
                    <summary>
                      Participants ({d[s === "a" ? "pa" : "pb"].length})
                    </summary>
                    <Picker
                      items={people}
                      selected={d[s === "a" ? "pa" : "pb"]}
                      exclude={d[s === "a" ? "pb" : "pa"]}
                      update={(v) => patch({ ["p" + s]: v })}
                    />
                  </details>
                )}
              </div>
            );
          })}
        </div>
        {!running &&
          canPlay &&
          c.players.length > 0 &&
          (!d.pa.length || !d.pb.length) && (
            <p>Select participants on each side to update individual stats.</p>
          )}
        {!running && canPlay && (
          <button onClick={() => patch({ a: d.b, b: d.a, pa: d.pb, pb: d.pa })}>
            Swap teams
          </button>
        )}
        {!running && (
          <div className="row">
            <select
              aria-label="Format"
              value={d.format}
              onChange={(e) => patch({ format: e.target.value })}
            >
              <option>Casual</option>
              <option>Singles</option>
              <option>Doubles</option>
            </select>
            <label className="row">
              <input
                type="checkbox"
                checked={d.best}
                onChange={() =>
                  patch({ best: !d.best, games: games.slice(0, 1) })
                }
              />
              Best of three
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={d.standard}
                onChange={() => patch({ standard: !d.standard })}
              />
              Standard 21
            </label>
          </div>
        )}
        {live && !running && !d.standard && (
          <label>
            First to
            <input
              type="number"
              min="1"
              max="999"
              value={d.target}
              onChange={(e) => patch({ target: Number(e.target.value) })}
            />
          </label>
        )}
        {!live &&
          games.map((pair, n) => (
            <div key={n}>
              {d.best && <small>Game {n + 1}</small>}
              <div className="grid grid-cols-2 gap-3">
                {pair.map((v, i) => (
                  <input
                    className="scoreInput"
                    aria-label={"Game " + (n + 1) + " team " + "AB"[i]}
                    key={i}
                    inputMode="numeric"
                    placeholder="0"
                    value={v < 0 ? "" : v}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (!/^\d{0,3}$/.test(value)) return;
                      const next = structuredClone(games);
                      next[n][i] = value ? Number(value) : -1;
                      if (
                        d.best &&
                        next.length === 3 &&
                        Math.max(...tally(next.slice(0, 2))) === 2 &&
                        next.slice(0, 2).every((g) => valid(g, d.standard))
                      )
                        next.pop();
                      patch({ games: next });
                    }}
                  />
                ))}
              </div>
              {pair.every((v) => v >= 0) && !valid(pair, d.standard) && (
                <p>
                  Check the score.{" "}
                  {d.standard
                    ? "Win at 21 by two or continue to 30."
                    : "Ties cannot be saved."}
                </p>
              )}
            </div>
          ))}
        {!live &&
          d.best &&
          !winner &&
          games.length < 3 &&
          games.every((g) => valid(g, d.standard)) && (
            <button onClick={() => patch({ games: [...games, [-1, -1]] })}>
              <Plus />
              Game {games.length + 1}
            </button>
          )}
        {running && (
          <div className="between">
            <button
              disabled={!d.points.length}
              onClick={() => advance(d.points.slice(0, -1))}
            >
              <Undo2 />
              Undo
            </button>
            <b>
              Games{" "}
              {tally(
                games.filter((g) =>
                  d.standard ? valid(g) : Math.max(...g) >= d.target,
                ),
              ).join(" – ")}
            </b>
            <button
              onClick={() => {
                if (confirm("Reset scores and timer?"))
                  patch({ points: [], games: [[0, 0]], start: 0, stop: 0 });
              }}
            >
              <RotateCcw />
              Reset
            </button>
          </div>
        )}
        {winner && canPlay && (!live || d.stop > 0) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="won"
          >
            {name(winner)} won by{" "}
            {d.best
              ? Math.abs(tally(games)[0] - tally(games)[1]) +
                (Math.abs(tally(games)[0] - tally(games)[1]) === 1
                  ? " game"
                  : " games")
              : Math.abs(last[0] - last[1]) +
                (Math.abs(last[0] - last[1]) === 1 ? " point" : " points")}
          </motion.div>
        )}
        <label>
          Date & time · {c.timezone}
          <input
            type="datetime-local"
            value={d.date}
            onChange={(e) => patch({ date: e.target.value })}
          />
        </label>
        <details>
          <summary>Court & notes</summary>
          <input
            placeholder="Court or location"
            value={d.court || ""}
            onChange={(e) => patch({ court: e.target.value })}
          />
          <textarea
            placeholder="Notes"
            value={d.notes || ""}
            onChange={(e) => patch({ notes: e.target.value })}
          />
        </details>
      </div>
      <div className="actions row">
        <button
          disabled={busy}
          onClick={() => {
            if (confirm("Discard this draft?")) {
              localStorage.removeItem(key);
              set(fresh());
            }
          }}
        >
          Discard
        </button>
        {live && !running ? (
          <button
            className="primary grow"
            disabled={
              !canPlay ||
              !Number.isInteger(d.target) ||
              d.target < 1 ||
              d.target > 999
            }
            onClick={() => patch({ start: Date.now() })}
          >
            Start match
          </button>
        ) : (
          <button
            className="primary grow"
            disabled={
              !winner || !canPlay || busy || !d.date || (live && !d.stop)
            }
            onClick={submit}
          >
            <Check />
            {busy
              ? "Saving…"
              : d.pending
                ? "Retry save"
                : live
                  ? "Finish & save"
                  : "Save match"}
          </button>
        )}
      </div>
    </div>
  );
}
