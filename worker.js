const name = "rally-VERSION",
  assets = ASSET_LIST;
self.oninstall = (event) => event.waitUntil((async () => {
  // Install the shell atomically. A failed update leaves the previous worker in charge.
  const cache = await caches.open(name);
  await cache.addAll(assets.map(path => new Request(new URL(path, location.origin), {
    cache: "reload", credentials: "omit", redirect: "error",
  })));
  await self.skipWaiting();
})());
self.onactivate = (event) => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith("rally-") && k !== name).map(k => caches.delete(k)));
  await self.clients.claim();
})());

async function navigate(request) {
  let response;
  try {
    response = await fetch(request, { cache: "no-cache" });
    if (response.status < 500) return response;
  } catch {
    // Only the anonymous precached shell may be replayed. Never persist a callback URL.
  }
  const cache = await caches.open(name);
  return (await cache.match("/")) || (await cache.match("/offline.html")) || response || Response.error();
}

self.onfetch = (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== location.origin || request.method !== "GET" ||
      request.headers.has("authorization") || request.headers.has("range")) return;
  if (request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(navigate(request));
  } else if (url.pathname !== "/" && !url.search && assets.includes(url.pathname)) {
    event.respondWith(caches.open(name).then(async cache =>
      (await cache.match(url.pathname)) || fetch(request)));
  }
};
