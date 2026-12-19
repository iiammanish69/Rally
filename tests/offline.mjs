import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

const origin = "https://rally.orbitat.in";
const source = (await readFile("worker.js","utf8")).replace("ASSET_LIST",
  JSON.stringify(["/", "/app.js", "/offline.html"])).replace("VERSION","42");
function boot(connected = false) {
  const self = {skipWaiting: async () => {}, clients: {claim: async () => {}}};
  const files = new Map(), deleted = [];
  const cache = {
    addAll: async requests => requests.forEach(r => {
      assert.equal(r.credentials, "omit");
      files.set(new URL(r.url).pathname, new Response("cache:" + new URL(r.url).pathname));
    }),
    match: async path => files.get(path)?.clone(),
  };
  const caches = {open: async () => cache, keys: async () => ["rally-1","another-app","rally-42"],
    delete: async k => deleted.push(k)};
  runInNewContext(source, { self, location:{origin}, caches, URL, Request, Response,
    fetch: async () => { if (!connected) throw Error("offline"); return new Response("current"); } });
  function dispatch(url, mode = "navigate", method = "GET", headers = {}) {
    let result;
    self.onfetch({request:{url:new URL(url,origin).href, method, mode, headers:new Headers(headers)},
      respondWith(p) {result = p;}});
    return result;
  }
  const wait = handler => new Promise((resolve,reject) => handler({ waitUntil:p => p.then(resolve,reject) }));
  return {self, wait, dispatch, files, deleted};
}
test("Cached shell, offline fallback, cache isolation and current navigation", async () => {
  const {self,wait,dispatch,files,deleted} = boot();
  await wait(self.oninstall);
  await wait(self.onactivate);
  assert.deepEqual(deleted, ["rally-1"]);
  assert.equal(await (await dispatch("/?code=temporary")).text(), "cache:/");
  assert.equal(await (await dispatch("/app.js","cors")).text(), "cache:/app.js");
  assert.equal(files.size,3);
  files.delete("/");
  assert.equal(await (await dispatch("/")).text(), "cache:/offline.html");
  assert.equal(await (await boot(true).dispatch("/")).text(),"current");
});
test("Worker ignores API requests, auth headers, partial content and DAL", () => {
  const {dispatch} = boot();
  for (const path of ["/api","https://example.org/","/.well-known/assetlinks.json","/app.js?token=test"])
    assert.equal(dispatch(path,"cors"),undefined);
  assert.equal(dispatch("/", "navigate","POST"),undefined);
  assert.equal(dispatch("/", "navigate","GET",{authorization:"test"}),undefined);
  assert.equal(dispatch("/app.js","cors","GET",{range:"bytes=0-8"}),undefined);
});
