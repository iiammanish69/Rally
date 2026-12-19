const name = "rally-VERSION",
  assets = ASSET_LIST;
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) => c.addAll(assets))
      .then(() => self.skipWaiting()),
  );
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("rally-") && k !== name)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
self.onfetch = (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== "GET") return;
  // Installed apps should fetch the current release on a new navigation.
  // Keep the previously installed bundle available on a failed connection.
  if (e.request.mode === "navigate" && url.pathname === "/") {
    e.respondWith(
      fetch(e.request, { cache: "no-cache" })
        .then(async (response) => {
          if (response.ok) return response;
          return (await caches.match("/")) || response;
        })
        .catch(async () => (await caches.match("/")) || Response.error()),
    );
    return;
  }
  if (assets.includes(url.pathname))
    e.respondWith(
      caches.match(url.pathname).then((r) => r || fetch(e.request)),
    );
};
