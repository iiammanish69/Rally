import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
import { callbackMessage } from "./oauth";
export const authReturnError = callbackMessage(location.search, location.hash);
export const cloud =
  url && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;
export async function rpc<T = string>(
  op: string,
  w: string | null = null,
  p: unknown = {},
  signal?: AbortSignal,
): Promise<T> {
  if (
    !import.meta.env.VITE_SUPABASE_URL &&
    !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  )
    return (await import("./local")).local(op, w, p) as Promise<T>;
  if (!cloud)
    throw Error(
      "Incomplete Supabase configuration. Set URL and publishable key together.",
    );
  if (["custom", "saveSport", "archiveSport"].includes(op)) {
    const { data, error } = await cloud.functions.invoke("rally-score", {
      body: { op, w, p },
    });
    if (error) {
      const msg = await error.context?.json?.().catch(() => null);
      throw Error(msg?.error || error.message);
    }
    if (!data?.id) throw Error("Save unconfirmed. Retry to sync.");
    return data.id;
  }
  const request = cloud.rpc(
    ["read", "public"].includes(op) ? "rally_feed" : "rally",
    { op, w, p },
  );
  const { data, error } = await (signal
    ? request.abortSignal(signal)
    : request);
  if (error) throw Error(error.message);
  return data;
}
export const get = (key: string) => {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
};
export const put = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    if (window.self === window.top) throw e;
  }
};
export const go = (path: string) => {
  location.hash = "/" + path;
  window.scrollTo(0, 0);
};
export { appLink as link } from "./oauth";
export const uid = () => crypto.randomUUID();
export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : String(e);
