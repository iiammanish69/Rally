import type { SupabaseClient, RealtimeChannel } from "@supabase/supabase-js";

// A change is only a hint. Scores, names and permissions always come from the
// authorized feed, including after a socket reconnect or a restored mobile tab.
export function feedQueue<T>(
  read: (signal: AbortSignal) => Promise<T>,
  apply: (data: T) => void,
  onError: (e: unknown) => void,
  timeout = 14000,
) {
  let active = true,
    busy = false,
    request: AbortController | undefined;
  // Wait for the read requested by this caller, never for every later event.
  // Otherwise a stream of edits on slow mobile data can leave Save spinning.
  let waiting: { done: Promise<void>; resolve: () => void } | undefined;
  async function drain() {
    while (active && waiting) {
      const batch = waiting;
      waiting = undefined;
      const controller = (request = new AbortController());
      const deadline = setTimeout(() => controller.abort(), timeout);
      try {
        const data = await read(controller.signal);
        if (active) apply(data);
      } catch (e) {
        if (active)
          onError(
            controller.signal.aborted ? Error("Sync timed out. Retrying…") : e,
          );
      } finally {
        clearTimeout(deadline);
        batch.resolve();
      }
    }
    busy = false;
  }
  function refresh() {
    if (!active) return Promise.resolve();
    if (!waiting) {
      let resolve!: () => void;
      const done = new Promise<void>((r) => {
        resolve = r;
      });
      waiting = { done, resolve };
    }
    if (!busy) {
      busy = true;
      queueMicrotask(drain);
    }
    return waiting.done;
  }
  return {
    refresh,
    stop() {
      active = false;
      waiting?.resolve();
      request?.abort();
    },
  };
}
export async function publicTopic(token: string) {
  const bytes = new TextEncoder().encode("rally-public:" + token.toLowerCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return (
    "rally-public:" +
    Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("")
  );
}
export type Connection = "Connecting" | "Live" | "Polling";
export function watchClub(
  client: SupabaseClient,
  club: string,
  token: string,
  refresh: () => Promise<void>,
  status: (value: Connection) => void,
  received: () => void,
) {
  let closed = false,
    connected = false,
    channel: RealtimeChannel | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined,
    poll: ReturnType<typeof setInterval> | undefined;
  let attempt = 0,
    lastEvent = 0,
    queued: ReturnType<typeof setTimeout> | undefined;
  const foreground = () => navigator.onLine && !document.hidden;
  const resume = () => {
    if (foreground()) void refresh();
  };
  function signal() {
    if (closed || !navigator.onLine) return;
    received();
    // Coalesce bursts without postponing the first change. Anonymous messages
    // cannot inject records or force an unbounded sequence of reads.
    const now = Date.now(),
      delay = (token ? 750 : 180) - (now - lastEvent);
    if (queued) return;
    if (delay <= 0) {
      lastEvent = now;
      void refresh();
    } else
      queued = setTimeout(() => {
        queued = undefined;
        lastEvent = Date.now();
        void refresh();
      }, delay);
  }
  function schedule(state: Connection) {
    connected = state === "Live";
    status(state);
    clearInterval(poll);
    poll = setInterval(resume, connected ? (token ? 5000 : 15000) : 3000);
  }
  function reconnect() {
    if (closed || retry) return;
    schedule("Polling");
    retry = setTimeout(
      async () => {
        retry = undefined;
        if (closed || connected) return;
        const previous = channel;
        channel = undefined;
        if (previous) await client.removeChannel(previous).catch(() => {});
        if (!closed) void join();
      },
      Math.min(30000, 3000 * 2 ** Math.min(attempt++, 4)),
    );
  }
  async function join() {
    try {
      const topic = token
        ? await publicTopic(token)
        : "club:" + club + ":" + crypto.randomUUID();
      if (closed) return;
      const current = (channel = client.channel(topic));
      if (token) current.on("broadcast", { event: "refresh" }, signal);
      else
        current.on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "workspaces",
            filter: "id=eq." + club,
          },
          signal,
        );
      current.subscribe((state) => {
        if (closed || channel !== current) return;
        if (state === "SUBSCRIBED") {
          clearTimeout(retry);
          retry = undefined;
          attempt = 0;
          schedule("Live");
          // A commit may fall between the initial read and channel registration.
          void refresh();
        } else reconnect();
      });
    } catch {
      reconnect();
    }
  }
  schedule("Connecting");
  void join();
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", resume);
  window.addEventListener("focus", resume);
  return () => {
    closed = true;
    clearInterval(poll);
    clearTimeout(retry);
    clearTimeout(queued);
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("pageshow", resume);
    window.removeEventListener("focus", resume);
    if (channel) void client.removeChannel(channel).catch(() => {});
  };
}
