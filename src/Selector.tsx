import { useState, useRef } from "react";
import {
  ChevronDown,
  X,
  Plus,
  Pencil,
  Layers,
  Target,
  Goal,
  Gamepad2,
  Spade,
  Trophy,
  Club,
  Crown,
  Table2,
  Volleyball,
  CircleDashed,
  Swords,
  Dices,
  Crosshair,
  CircleDot,
  Grid3X3,
  Disc3,
  Hand,
  Mic,
  Music,
  Boxes,
  Flag,
  Timer,
  Car,
  Shield,
  Feather,
  Joystick,
  Castle,
} from "lucide-react";
import { useClub } from "./main";
import { type Custom, type Sport, outcomes } from "./sports";
import { errorText, uid } from "./api";
import { gameOf } from "./game";
const icons: Record<string, typeof Trophy> = {
  football: Goal,
  basket: CircleDashed,
  cricket: Club,
  sets: Volleyball,
  badminton: Feather,
  kabaddi: Hand,
  kho: Timer,
  rugby: Shield,
  baseball: CircleDot,
  handball: Goal,
  tennis: CircleDot,
  chess: Crown,
  carrom: Disc3,
  series: Swords,
  bowling: CircleDot,
  darts: Target,
  target: Goal,
  party: Dices,
  survival: Boxes,
  rounds: Mic,
  tic: Grid3X3,
  battle: Crosshair,
  maps: Gamepad2,
  cod: Crosshair,
  custom: Trophy,
  "table-tennis": Table2,
  "playing-cards": Spade,
  antakshari: Music,
  "rocket-league": Car,
  monopoly: Castle,
  "clash-royale": Crown,
  "arm-wrestling": Hand,
  "air-hockey": Disc3,
  "ea-fc-fifa": Joystick,
  "free-fire": Flag,
  squash: CircleDot,
  pickleball: CircleDot,
  pool: CircleDot,
  snooker: CircleDot,
  billiards: CircleDot,
};
function Icon({ g }: { g?: Sport }) {
  const I = g ? icons[g.id] || icons[g.kind] || Trophy : Layers;
  return <I />;
}
export function Num({
  label,
  value,
  set,
  max = 1000000,
  min = 0,
}: {
  label: string;
  value: number;
  set: (v: number) => void;
  max?: number;
  min?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        inputMode="numeric"
        value={value || ""}
        placeholder="0"
        onChange={(e) => set(Number(e.target.value))}
      />
    </label>
  );
}
export function Selector() {
  const { sports, game, all, selectSport, admin, save } = useClub();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, search] = useState(""),
    [edit, change] = useState<Custom>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  function close() {
    ref.current?.close();
    change(undefined);
    fail("");
    search("");
  }
  function pick(id: string) {
    selectSport(id);
    close();
  }
  async function store(game: Custom) {
    wait(true);
    fail("");
    try {
      await save("custom", {
        id: game.id,
        revision: game.revision,
        mutation: uid(),
        custom: game,
      });
      pick(game.archived ? "all" : game.id);
    } catch (e) {
      fail(errorText(e));
    } finally {
      wait(false);
    }
  }
  const recent = [...new Set(all.map(gameOf))].slice(0, 4);
  const list = sports.filter((g) =>
    g.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const sections = [...new Set(list.map((g) => g.category))];
  function item(g: Sport) {
    return (
      <div key={g.id} className="row">
        <button
          className={"sport-item " + (game?.id === g.id ? "chosen" : "")}
          onClick={() => pick(g.id)}
        >
          <Icon g={g} />
          {g.name}
          {g.custom?.archived ? " · Archived" : ""}
        </button>
        {admin && g.custom && (
          <button
            aria-label={"Edit " + g.name}
            onClick={() => change(g.custom)}
          >
            <Pencil />
          </button>
        )}
      </div>
    );
  }
  return (
    <>
      <button
        className="game-switch"
        aria-label={"Choose game · " + (game?.name || "All Games")}
        onClick={() => ref.current?.showModal()}
      >
        <Icon g={game} />
        <strong>{game?.name || "All Games"}</strong>
        <ChevronDown />
      </button>
      <dialog
        className="game-list"
        aria-label="Games"
        ref={ref}
        onCancel={close}
      >
        <div className="stack">
          <div className="between">
            <h2>
              {edit
                ? edit.revision
                  ? "Edit game"
                  : "Custom game"
                : "Choose game"}
            </h2>
            <button aria-label="Close games" onClick={close}>
              <X />
            </button>
          </div>
          {edit ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                store(edit);
              }}
            >
              <label>
                Game name
                <input
                  required
                  maxLength={60}
                  value={edit.name}
                  onChange={(e) => change({ ...edit, name: e.target.value })}
                />
              </label>
              <div className="sport-grid">
                <label>
                  Competitors
                  <select
                    value={edit.mode}
                    onChange={(e) =>
                      change({
                        ...edit,
                        mode: e.target.value as Custom["mode"],
                      })
                    }
                  >
                    <option>Players</option>
                    <option>Teams</option>
                  </select>
                </label>
                {(
                  [
                    "count",
                    "size",
                    "rounds",
                    "best",
                    "target",
                    "minutes",
                  ] as const
                ).map((v, i) =>
                  (v === "size" && edit.mode === "Players") ||
                  (v === "rounds" && edit.best > 1) ? null : (
                    <Num
                      key={v}
                      label={
                        [
                          edit.mode,
                          "Players per team",
                          "Rounds",
                          "Best of",
                          "Target (optional)",
                          "Minutes",
                        ][i]
                      }
                      value={edit[v]}
                      set={(x) => change({ ...edit, [v]: x })}
                    />
                  ),
                )}
                <label>
                  Winner
                  <select
                    value={edit.rule}
                    onChange={(e) =>
                      change({
                        ...edit,
                        rule: e.target.value as Custom["rule"],
                      })
                    }
                  >
                    {outcomes.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Increments
                  <input
                    value={edit.steps}
                    onChange={(e) => change({ ...edit, steps: e.target.value })}
                  />
                </label>
              </div>
              <label className="row">
                <input
                  type="checkbox"
                  checked={edit.draw}
                  onChange={(e) => change({ ...edit, draw: e.target.checked })}
                />
                Allow draws
              </label>
              <label>
                Rules and notes
                <textarea
                  value={edit.notes}
                  onChange={(e) => change({ ...edit, notes: e.target.value })}
                />
              </label>
              <p>
                Use an odd best-of length. A series uses two competitors and
                highest or lowest scoring.
              </p>
              {error && <p role="alert">{error}</p>}
              <button className="primary" disabled={busy}>
                Save game
              </button>
              {!!edit.revision && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      edit.archived ||
                      confirm("Archive this game? Results stay available.")
                    )
                      store({ ...edit, archived: !edit.archived });
                  }}
                >
                  {edit.archived ? "Restore" : "Archive"} game
                </button>
              )}
            </form>
          ) : (
            <>
              <input
                type="search"
                placeholder="Search games"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="row">
                <button onClick={() => pick("all")}>
                  <Layers />
                  All Games
                </button>
                {admin && (
                  <button
                    onClick={() =>
                      change({
                        id: uid(),
                        name: "",
                        mode: "Players",
                        count: 2,
                        size: 2,
                        rounds: 1,
                        minutes: 0,
                        target: 0,
                        best: 1,
                        rule: "Highest",
                        draw: false,
                        steps: "1",
                        notes: "",
                        archived: false,
                        revision: 0,
                      })
                    }
                  >
                    <Plus />
                    Custom game
                  </button>
                )}
              </div>
              {!query && recent.length > 0 && (
                <div>
                  <small>Recently played</small>
                  {recent
                    .map((id) => sports.find((g) => g.id === id))
                    .map((g) => g && item(g))}
                </div>
              )}
              {sections.map((cat) => (
                <div key={cat}>
                  <small>{cat}</small>
                  {list.filter((g) => g.category === cat).map(item)}
                </div>
              ))}
              {!list.length && <p>No matching games</p>}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
