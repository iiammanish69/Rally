import { feedQueue, watchClub, type Connection } from "./sync";
import { lazy, Suspense } from "react";
import { Selector } from "./Selector";
import { sports, badminton, customSport, type Sport } from "./sports";
import { normalize, gameOf, spec } from "./game";
const SportRecord = lazy(() => import("./SportRecord"));
import { ImportClub } from "./ImportClub";
import { createRoot } from "react-dom/client";
import {
  useEffect,
  useState,
  useRef,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { DateTime as DT } from "luxon";
import { MotionConfig, motion } from "framer-motion";
import {
  LayoutDashboard,
  Swords,
  Users,
  UserRound,
  CalendarDays,
  Trophy,
  ArrowLeftRight,
  Settings,
  Plus,
  Sun,
  Moon,
  ChevronDown,
  Menu,
  X,
  Check,
  Radio,
  HardDrive,
  Cloud,
  Share2,
  Copy,
  ArrowRight,
  LogOut,
  ChevronRight,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import { cloud, go, get, put, rpc, link, errorText } from "./api";
import type { Club, Entity } from "./game";
import {
  Home,
  History,
  Profile,
  Directory,
  Journal,
  Rankings,
  Compare,
  Detail,
} from "./pages";
import { RecordMatch } from "./record";
type Summary = { id: string; name: string };
type Ctx = {
  c: Club;
  game?: Sport;
  sports: Sport[];
  all: Club["matches"];
  selectSport: (id: string) => void;
  admin: boolean;
  write: boolean;
  today: DT;
  user: string;
  notify: (s: string) => void;
  save: (op: string, p: unknown) => Promise<string>;
  refresh: () => Promise<void>;
  prefix: string;
};
export const Context = createContext<Ctx>(null!);
export const useClub = () => useContext(Context);
export function Avatar({ item }: { item?: Partial<Entity> }) {
  return (
    <span className="avatar" style={{ background: item?.color || "#e4e7dd" }}>
      {item?.photo ? (
        <img alt="" src={item.photo} />
      ) : (
        item?.initials || item?.name?.slice(0, 2).toUpperCase() || "R"
      )}
    </span>
  );
}
export function Logo() {
  return (
    <b className="logo">
      <svg viewBox="0 0 40 36" width="39" fill="currentColor">
        <path d="M0 27 12 5h8L8 27Zm11 0L23 5h8L19 27Zm11 0L34 5h6L28 27Z" />
      </svg>
      RALLY.
    </b>
  );
}
const nav = [
  ["", "Dashboard", LayoutDashboard],
  ["matches", "Matches", Swords],
  ["calendar", "Calendar", CalendarDays],
  ["teams", "Teams", Users],
  ["players", "Players", UserRound],
  ["rankings", "Rankings", Trophy],
  ["compare", "Head-to-head", ArrowLeftRight],
  ["live", "Live scoreboard", Radio],
  ["settings", "Settings", Settings],
] as const;
import { standaloneLink, appOrigin } from "./oauth";
import { authReturnError } from "./api";
function Auth({ notify }: { notify: (s: string) => void }) {
  const [email, set] = useState(""),
    [password, pw] = useState(""),
    [signup, toggle] = useState(false);
  const embedded = window.self !== window.top;
  const returnUrl = appOrigin + "/";
  const openUrl = standaloneLink(location.hash);
  const [problem, report] = useState(authReturnError);
  const [starting, start] = useState(false);
  return (
    <section className="gate panel stack">
      <Logo />
      <h1>{signup ? "Create account" : "Sign in"}</h1>
      {problem && (
        <p className="notice" role="alert">
          {problem}
        </p>
      )}
      {embedded ? (
        <div className="stack">
          <p>Open RALLY in a separate browser tab to sign in with Google.</p>
          <a
            className="oauth-open"
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open RALLY in a new tab
          </a>
          <details>
            <summary>New tab didn’t open?</summary>
            <p>Copy this address into your browser.</p>
            <input
              readOnly
              aria-label="Published RALLY address"
              value={openUrl}
              onFocus={(e) => e.currentTarget.select()}
            />
          </details>
        </div>
      ) : (
        <button
          disabled={starting}
          onClick={async () => {
            report("");
            start(true);
            try {
              localStorage.setItem("rally-auth-check", "1");
              localStorage.removeItem("rally-auth-check");
              if (location.hash.startsWith("#/invite/"))
                sessionStorage.setItem("invite", location.hash);
              const response = await fetch(
                import.meta.env.VITE_SUPABASE_URL + "/auth/v1/settings",
                {
                  headers: {
                    apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
                  },
                  signal: AbortSignal.timeout(10000),
                },
              );
              if (!response.ok)
                throw Error(
                  "Sign-in service is unavailable. Try again in a moment.",
                );
              if (!(await response.json()).external?.google)
                throw Error(
                  "Google sign-in is unavailable for this club service. Use email to sign in.",
                );
              const { data, error } = await cloud!.auth.signInWithOAuth({
                provider: "google",
                options: {
                  redirectTo: returnUrl,
                  skipBrowserRedirect: true,
                },
              });
              if (error || !data.url)
                throw Error(
                  "Could not start Google sign-in. Try again or use email.",
                );
              location.assign(data.url);
            } catch (e) {
              report(
                e instanceof DOMException && e.name === "SecurityError"
                  ? "Allow site storage in your browser to stay signed in."
                  : e instanceof TypeError
                    ? "Could not reach the sign-in service. Check your connection and retry."
                    : errorText(e),
              );
            } finally {
              start(false);
            }
          }}
        >
          {starting ? "Connecting to Google…" : "Continue with Google"}
        </button>
      )}
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            if (location.hash.startsWith("#/invite/"))
              sessionStorage.setItem("invite", location.hash);
            const { error, data } = signup
              ? await cloud!.auth.signUp({
                  email,
                  password,
                  options: { emailRedirectTo: returnUrl },
                })
              : await cloud!.auth.signInWithPassword({ email, password });
            if (error) throw error;
            if (!data.session)
              notify("Check your email to confirm your account.");
          } catch (e) {
            notify(errorText(e));
          }
        }}
      >
        <label>
          Email
          <input
            required
            type="email"
            value={email}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Password
          <input
            required
            minLength={8}
            type="password"
            value={password}
            onChange={(e) => pw(e.target.value)}
          />
        </label>
        <button className="primary">
          {signup ? "Create account" : "Sign in"}
          <ArrowRight />
        </button>
      </form>
      <button onClick={() => toggle(!signup)}>
        {signup ? "Already registered? Sign in" : "Create account"}
      </button>
    </section>
  );
}
function App() {
  const preferences = useRef(new Map<string, string>());
  const [, redraw] = useState(0);
  const [route, setRoute] = useState(location.hash),
    [dark, theme] = useState(get("theme") === "dark"),
    [toast, message] = useState(""),
    [error, fail] = useState(""),
    [menu, show] = useState(false);
  const [user, identify] = useState(cloud ? "" : "device"),
    [clubs, list] = useState<Summary[]>([]),
    [club, select] = useState(""),
    [c, set] = useState<Club>(),
    [loaded, ready] = useState(false),
    [offline, network] = useState(!navigator.onLine);
  const parts = route.replace(/^#\/?/, "").split("/"),
    token = parts[0] === "public" ? parts[1] : "",
    prefix = token ? "public/" + token + "/" : "";
  const [scope, view] = useState("");
  const [path = "", id] = parts.slice(token ? 2 : 0);
  const [, minute] = useState(0);
  useEffect(() => {
    const handle = setInterval(() => minute((x) => x + 1), 60000);
    return () => clearInterval(handle);
  }, []);
  const timer = useRef(0);
  const [connection, status] = useState<Connection>("Connecting");
  const [lastSignal, received] = useState("");
  const [checked, stamp] = useState("");
  const [stale, stalled] = useState(false);
  const current = useRef<{
    scope: string;
    refresh: () => Promise<void>;
  } | null>(null);
  const identity = useRef("");
  function notify(s: string) {
    message(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => message(""), 4500);
  }
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    put("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const hash = () => {
      setRoute(location.hash);
      show(false);
      window.scrollTo(0, 0);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") show(false);
    };
    window.addEventListener("keydown", escape);
    const online = () => network(!navigator.onLine);
    window.addEventListener("hashchange", hash);
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    const auth = cloud?.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id || "";
      if (event === "TOKEN_REFRESHED" && id === identity.current)
        void current.current?.refresh();
      const changed = identity.current !== id;
      identity.current = id;
      identify(id);
      if (!session || changed) {
        select("");
        if (!location.hash.startsWith("#/public/")) set(undefined);
        ready(false);
        list([]);
      }
    });
    return () => {
      auth?.data.subscription.unsubscribe();
      window.removeEventListener("keydown", escape);
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
    };
  }, []);
  const key = "club:" + user;
  async function choose(id: string) {
    put(key, id);
    set(undefined);
    select(id);
    go("");
  }
  useEffect(() => {
    if (token || !user) return;
    if (sessionStorage.getItem("invite") && path !== "invite") {
      location.hash = sessionStorage.getItem("invite")!;
      return;
    }
    if (path === "invite") sessionStorage.removeItem("invite");
    let cancelled = false;
    async function init() {
      let all = await rpc<Summary[]>("clubs");
      if (cancelled) return;
      let selected = get(key);
      if (!cloud && !all.length) {
        selected = await rpc("create", null, { name: "My Club" });
        all = await rpc("clubs");
      }
      if (parts[0] === "invite" && parts[1] && cloud) {
        try {
          selected = await rpc("join", null, { id: parts[1] });
          if (cancelled) return;
          put(key, selected);
          all = await rpc("clubs");
          notify("Club joined");
        } catch (e) {
          notify(errorText(e));
        }
        go("");
      }
      if (cancelled) return;
      list(all);
      ready(true);
      select(all.find((x) => x.id === selected)?.id || all[0]?.id || "");
      fail("");
    }
    init().catch((e) => {
      if (cancelled) return;
      if (get(key) && !navigator.onLine) {
        select(get(key));
        ready(true);
      } else fail(errorText(e));
    });
    return () => {
      cancelled = true;
    };
  }, [user, token, path === "invite", offline && !loaded]);
  const cache = "data:" + user + ":" + club;
  const feedScope = JSON.stringify([user, club, token]);
  function refresh() {
    const target = current.current;
    return target?.scope === feedScope ? target.refresh() : Promise.resolve();
  }
  useEffect(() => {
    if (!token && (!club || !user)) return;
    let previous: Club | undefined;
    const time = () => new Date().toLocaleTimeString();
    received("");
    stamp("");
    stalled(false);
    const queue = feedQueue(
      async (signal) => {
        if (cloud && !navigator.onLine) throw Error("Offline");
        return normalize(
          await rpc<Club>(
            token ? "public" : "read",
            token ? null : club,
            token ? { id: token } : {},
            signal,
          ),
        );
      },
      (data) => {
        if (previous && previous.id === data.id && !document.hidden) {
          const pref = ["game", token ? "shared" : user, data.id].join(":");
          const filter = preferences.current.get(pref) || "badminton";
          const existing = new Map(
            previous.matches.map((m) => [m.id, m.updated_at]),
          );
          const changed = data.matches.find(
            (m) => existing.get(m.id) !== m.updated_at,
          );
          if (changed && filter !== "all" && filter !== gameOf(changed)) {
            notify(
              (changed.x ? spec(changed.x).name : "Badminton") +
                " result updated · See All Games",
            );
          }
        }
        previous = data;
        view(token);
        set(data);
        fail("");
        stalled(false);
        stamp(time());
        if (cloud && !token)
          try {
            put(
              cache,
              JSON.stringify({ ...data, members: undefined, links: undefined }),
            );
            put(key, club);
          } catch {
            /* Browser quota never affects a committed match. */
          }
      },
      (e) => {
        stalled(true);
        if (!navigator.onLine && cloud) {
          if (!token && get(cache))
            try {
              const cached = JSON.parse(get(cache));
              if (cached.id === club) {
                view("");
                set((prev) =>
                  prev?.id === club && prev.role === cached.role
                    ? prev
                    : cached,
                );
                fail("");
                return;
              }
            } catch {
              /* Ignore invalid browser cache. */
            }
        }
        if (/denied|disabled|sign in required/i.test(errorText(e))) {
          set(undefined);
          if (!token) {
            try {
              localStorage.removeItem(cache);
              localStorage.removeItem(key);
            } catch {
              /* Cache unavailable */
            }
            select("");
            list((items) => items.filter((x) => x.id !== club));
            ready(true);
            notify("Your access has changed. Choose another club.");
          }
        }
        fail(errorText(e));
      },
    );
    current.current = { scope: feedScope, refresh: queue.refresh };
    void queue.refresh();
    const unsubscribe =
      cloud && !offline
        ? watchClub(cloud, club, token, queue.refresh, status, () =>
            received(time()),
          )
        : undefined;
    return () => {
      current.current = null;
      queue.stop();
      unsubscribe?.();
    };
  }, [feedScope, offline]);
  async function save(op: string, p: unknown) {
    if (cloud && !navigator.onLine)
      throw Error("Offline · pending sync. Reconnect and retry.");
    const roleChange =
      op === "role" ? (p as { id: string; role: string }) : null;
    if (roleChange)
      set(
        (prev) =>
          prev && {
            ...prev,
            members: prev.members
              ?.map((m) =>
                m.id === roleChange.id ? { ...m, role: roleChange.role } : m,
              )
              .filter((m) => m.role !== "remove"),
          },
      );
    const v = await rpc(op, club, p).catch((e) => {
      if (roleChange) {
        if (current.current?.scope === feedScope) void refresh();
      }
      throw e;
    });
    await refresh();
    navigator.vibrate?.(15);
    return v;
  }
  const alert = toast && (
    <div role="status" className="toast">
      {toast}
    </div>
  );
  if (!token && cloud && !user)
    return (
      <>
        <Auth notify={notify} />
        {alert}
      </>
    );
  if (!token && ((loaded && !club) || path === "new"))
    return (
      <div className="panel gate stack">
        <Logo />
        <h1>Create a club</h1>
        <ImportClub
          onDone={(id) => {
            put(key, id);
            location.hash = "/";
            location.reload();
          }}
        />
        {!club &&
          clubs.map((v) => (
            <button key={v.id} onClick={() => choose(v.id)}>
              {v.name}
            </button>
          ))}
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name"));
            try {
              const id = await rpc("create", null, { name });
              list([...clubs, { id, name }]);
              choose(id);
            } catch (e) {
              notify(errorText(e));
            }
          }}
        >
          <input name="name" required placeholder="Club name" />
          <button className="primary">Create club</button>
        </form>
        {club && <button onClick={() => go("")}>Cancel</button>}
        {alert}
      </div>
    );
  if (!c || scope !== token || (!token && c.id !== club))
    return (
      <div className="gate stack">
        <Logo />
        {error ? (
          <>
            {error}
            <button onClick={() => location.reload()}>Retry</button>
            <a href="#/">Home</a>
          </>
        ) : (
          <div className="skeleton">Opening your court…</div>
        )}
        {alert}
      </div>
    );
  const admin = ["owner", "admin"].includes(c.role),
    write = admin || c.role === "editor",
    today = DT.now().setZone(c.timezone);
  const registry = sports.concat((c.customs || []).map(customSport));
  const pref = ["game", token ? "shared" : user, c.id].join(":");
  if (!preferences.current.has(pref)) preferences.current.set(pref, get(pref));
  const selection = preferences.current.get(pref);
  const old =
    path === "record" && id ? c.matches.find((m) => m.id === id) : undefined;
  const selected =
    selection === "all"
      ? undefined
      : registry.find((g) => g.id === selection) || badminton;
  const game = old ? (old.x ? spec(old.x) : badminton) : selected;
  function selectSport(value: string) {
    preferences.current.set(pref, value);
    put(pref, value);
    show(false);
    if (id && ["record", "matches"].includes(path)) go(prefix + path);
    redraw((i) => i + 1);
  }
  const visible = {
    ...c,
    matches: game ? c.matches.filter((m) => gameOf(m) === game.id) : c.matches,
  };
  const record = !game ? (
    <div className="stack narrow">
      <h1>Choose a game</h1>
      <Selector />
    </div>
  ) : id && !old ? (
    <p>Match unavailable</p>
  ) : !old && game.custom?.archived ? (
    <p>This game is archived. Choose another game.</p>
  ) : game === badminton ? (
    <RecordMatch id={id} live={path === "live"} />
  ) : (
    <Suspense fallback={<div className="skeleton">Opening scores…</div>}>
      <SportRecord game={game} old={old} live={path === "live"} />
    </Suspense>
  );
  const pages: Record<string, ReactNode> = {
    "": <Home />,
    teams:
      id === "add" ? (
        <Directory add />
      ) : id ? (
        <Profile id={id} />
      ) : (
        <Directory />
      ),
    players: id ? <Profile player id={id} /> : <Directory player />,
    matches: id ? <Detail id={id} /> : <History />,
    calendar: <Journal />,
    rankings: <Rankings />,
    compare: <Compare />,
    settings: <SettingsPage />,
    record,
    live: record,
  };
  const item = (i: number, mobile = false) => {
    const [to, label, Icon] = nav[i];
    return (
      <a
        key={to}
        className={path === to ? "active" : ""}
        href={"#/" + prefix + to}
      >
        <Icon />
        {mobile && !i ? "Home" : label}
      </a>
    );
  };
  return (
    <Context.Provider
      value={{
        c: visible,
        game,
        sports: registry,
        all: c.matches,
        selectSport,
        admin,
        write,
        today,
        user,
        notify,
        save,
        refresh,
        prefix,
      }}
    >
      {menu && <div className="scrim" onClick={() => show(false)} />}
      <aside className={menu ? "open" : ""}>
        <div className="between">
          <a href={"#/" + prefix}>
            <Logo />
          </a>
          <button
            className="mobile"
            aria-label="Close"
            onClick={() => show(false)}
          >
            <X />
          </button>
        </div>
        <div className="switch">
          <Avatar item={{ name: c.name }} />
          <strong>{c.name}</strong>
          {!token && (
            <>
              <ChevronDown />
              <select
                aria-label="Switch club"
                value={club}
                onChange={(e) =>
                  e.target.value === "new" ? go("new") : choose(e.target.value)
                }
              >
                {clubs.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.id === club ? c.name : v.name}
                  </option>
                ))}
                <option value="new">+ Create club</option>
              </select>
            </>
          )}
        </div>
        <div className="desktop">
          <Selector />
        </div>
        <nav>
          {[0, 1, 2].map((i) => item(i))}
          <small>Club</small>
          {[3, 4, 5, 6].map((i) => item(i))}
          {write && item(7)}
        </nav>
        <nav className="mt-auto">
          {!token && item(8)}
          <button onClick={() => theme(!dark)}>
            {dark ? <Sun /> : <Moon />}
            {dark ? "Light" : "Dark"} mode
          </button>
        </nav>
        <div
          className="status"
          title={
            cloud && !offline
              ? [
                  checked && "Last synced " + checked,
                  lastSignal && "Last club update " + lastSignal,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : undefined
          }
        >
          {cloud ? <Cloud /> : <HardDrive />}
          {token
            ? "Public view"
            : cloud
              ? offline
                ? "Offline"
                : c.role
              : "This device only"}
          {cloud && !offline && (
            <span className="sync-state">
              {stale ? "Retrying" : connection}
            </span>
          )}
        </div>
      </aside>
      <header className="mobile between">
        <button aria-label="Menu" onClick={() => show(true)}>
          <Menu />
        </button>
        <Logo />
        <Selector />
        <button aria-label="Theme" onClick={() => theme(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </button>
      </header>
      <main>
        {error && (
          <div role="alert" className="notice">
            {error}
            <button onClick={refresh}>Retry</button>
          </div>
        )}
        {offline && cloud && (
          <p className="notice">Offline · cached results only</p>
        )}
        {cloud && !offline && connection === "Polling" && !error && (
          <p className="notice" role="status">
            Reconnecting · checking for updates every 3 seconds
          </p>
        )}
        <motion.div
          key={prefix + path + id + c.id + game?.id}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
        >
          {(!write && ["record", "live"].includes(path)) ||
          (token && path === "settings") ? (
            <Home />
          ) : (
            pages[path] || <Home />
          )}
        </motion.div>
      </main>
      <footer className="mobile">
        {item(0, true)}
        {item(1, true)}
        {write && (
          <a href="#/record">
            <span>
              <Plus />
            </span>
            Record
          </a>
        )}
        {item(3, true)}
        {item(5, true)}
      </footer>
      {alert}
    </Context.Provider>
  );
}
export function Share({ path }: { path: string }) {
  const { notify } = useClub();
  const url = link(path);
  return (
    <div className="row">
      <button
        onClick={() =>
          navigator.clipboard
            .writeText(url)
            .then(() => notify("Link copied"))
            .catch(() => prompt("Copy link", url))
        }
      >
        <Copy />
        Copy link
      </button>
      {typeof navigator.share === "function" && (
        <button onClick={() => navigator.share({ url }).catch(() => {})}>
          <Share2 />
          Share
        </button>
      )}
    </div>
  );
}
function SettingsPage() {
  const { c, save, admin, notify, user } = useClub();
  const [role, change] = useState("viewer");
  const run = (op: string, p: unknown) =>
    save(op, p)
      .then(() => notify("Changes saved"))
      .catch((e) => notify(errorText(e)));
  return (
    <div className="stack">
      <h1>Settings</h1>
      <div className="panel stack">
        <h2>{c.name}</h2>
        {admin && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              run("settings", {
                name: d.get("name"),
                timezone: d.get("zone"),
                public: d.has("public"),
              });
            }}
          >
            <label>
              Club name
              <input required name="name" defaultValue={c.name} />
            </label>
            <label>
              Time zone
              <select name="zone" defaultValue={c.timezone}>
                {Array.from(
                  new Set([
                    c.timezone,
                    "UTC",
                    ...Intl.supportedValuesOf("timeZone"),
                  ]),
                ).map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </label>
            {cloud && (
              <label className="row">
                <input
                  type="checkbox"
                  name="public"
                  defaultChecked={!!c.share}
                />
                Public read-only link including player names, photos and match
                notes
              </label>
            )}
            <button className="primary">
              <Check />
              Save changes
            </button>
          </form>
        )}
        {c.share && <Share path={"public/" + c.share} />}
        {!cloud && (
          <p>
            Device-only club. Clearing site data removes these records. Export
            backups regularly. Connect Supabase in your deployment for accounts,
            invitations and shared access.
          </p>
        )}
        <button onClick={() => go("new")}>
          Create another club
          <ChevronRight />
        </button>
      </div>
      {admin && cloud && (
        <section className="panel stack">
          <h2>Access</h2>
          {c.members?.map((m) => (
            <div className="between" key={m.id}>
              {m.email}
              {m.role === "owner" ? (
                "Owner"
              ) : (
                <select
                  value={m.role}
                  onChange={(e) => {
                    if (confirm("Change access for " + m.email + "?"))
                      run("role", { id: m.id, role: e.target.value });
                  }}
                >
                  {["viewer", "editor", "admin", "remove"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              )}
            </div>
          ))}
          <h2>Invitations</h2>
          <p>
            Anyone with a link can join for seven days. Revoking a link keeps
            existing members.
          </p>
          <div className="row">
            <select value={role} onChange={(e) => change(e.target.value)}>
              <option>viewer</option>
              <option>editor</option>
              <option>admin</option>
            </select>
            <button onClick={() => run("invite", { role })}>
              Generate link
            </button>
          </div>
          {c.links?.map((l) => (
            <div key={l.id} className="row">
              {l.role}
              <Share path={"invite/" + l.id} />
              <button onClick={() => run("revoke", l)}>Revoke</button>
            </div>
          ))}
        </section>
      )}
      {cloud && (
        <button
          onClick={() => {
            Object.keys(localStorage)
              .filter((k) => k.startsWith("data:" + user))
              .forEach((k) => localStorage.removeItem(k));
            cloud?.auth.signOut();
          }}
        >
          <LogOut />
          Sign out
        </button>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);
if (
  import.meta.env.PROD &&
  location.protocol === "https:" &&
  "serviceWorker" in navigator
)
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
    // Storage restrictions must not prevent normal online use.
  });
