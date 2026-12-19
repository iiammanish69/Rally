/** Use this deployment's origin so local clones never authenticate against another site. */
export function resolveAppOrigin(configured: string | undefined, current: string) {
  if (!configured?.trim()) return current;
  const url = new URL(configured.trim());
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) {
    throw new Error("VITE_APP_ORIGIN must be an HTTP(S) origin without a path.");
  }
  return url.origin;
}

export const appOrigin = resolveAppOrigin(
  import.meta.env?.VITE_APP_ORIGIN,
  typeof location === "undefined" ? "http://localhost:5173" : location.origin,
);

export function appLink(path: string) {
  return appOrigin + "/#/" + path;
}

export function standaloneLink(hash: string) {
  const invite = /^#\/invite\/[0-9a-f-]{36}$/i.test(hash);
  return appOrigin + "/" + (invite ? hash : "");
}

export function callbackMessage(search: string, hash: string) {
  for (const raw of [search, hash]) {
    const params = new URLSearchParams(raw.slice(1));
    if (
      params.has("error") ||
      params.has("error_code") ||
      params.has("error_description")
    ) {
      return params.get("error") === "access_denied"
        ? "Sign-in was cancelled or denied. Try again or sign in with email."
        : "Sign-in could not be completed. Start again from this page or use email.";
    }
  }
  return "";
}
