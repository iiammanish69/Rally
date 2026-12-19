import test from "node:test";
import assert from "node:assert/strict";
import { sports, initial } from "../src/sports.ts";
test("score endpoint verifies caller and recomputes outcomes before service writes", async (t) => {
  const env = {
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_ANON_KEY: "public-test",
    SUPABASE_SERVICE_ROLE_KEY: "server-test",
  };
  let handler,
    writes = 0;
  globalThis.Deno = {
    env: { get: (k) => env[k] },
    serve: (f) => (handler = f),
  };
  t.after(() => {
    delete globalThis.Deno;
  });
  await import("../supabase/functions/rally-score/index.ts");
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/user"))
      return options.headers.authorization === "Bearer accepted"
        ? Response.json({ id: "verified" })
        : new Response("", { status: 401 });
    assert.equal(url, env.SUPABASE_URL + "/rest/v1/rpc/rally_write");
    assert.equal(options.headers.apikey, env.SUPABASE_SERVICE_ROLE_KEY);
    const data = JSON.parse(options.body);
    assert.equal(data.actor, "verified");
    assert.equal(data.p.outcome.winner, 1);
    writes++;
    return Response.json(data.p.id);
  });
  const g = sports.find((x) => x.id === "football"),
    sheet = initial(g);
  sheet.entries.forEach((v, i) => {
    v.id = crypto.randomUUID();
    v.score = i;
  });
  const p = {
    id: crypto.randomUUID(),
    mutation: crypto.randomUUID(),
    revision: 0,
    sheet,
    played: new Date().toISOString(),
    notes: "",
    court: "",
    duration: 0,
    outcome: { winner: 0 },
  };
  const send = (token) =>
    handler(
      new Request("https://example.invalid", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        body: JSON.stringify({
          actor: "forged",
          w: crypto.randomUUID(),
          op: "saveSport",
          p,
        }),
      }),
    );
  assert.equal((await send("bad")).status, 401);
  assert.deepEqual(await (await send("accepted")).json(), { id: p.id });
  sheet.entries[1].score = -1;
  assert.equal((await send("accepted")).status, 400);
  assert.equal(writes, 1);
});
