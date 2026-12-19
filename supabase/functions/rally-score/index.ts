import { validate } from "../../../src/engine.ts";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization,apikey,x-client-info,content-type",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { headers, status });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!,
    key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  try {
    const authorization = req.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer "))
      return reply({ error: "Sign in required" }, 401);
    const user = await fetch(url + "/auth/v1/user", {
      headers: { authorization, apikey: Deno.env.get("SUPABASE_ANON_KEY")! },
    });
    if (!user.ok) return reply({ error: "Sign in again" }, 401);
    const { id: actor } = await user.json();
    if (!actor) return reply({ error: "Sign in required" }, 401);
    const body = await req.text();
    if (body.length > 512000)
      return reply({ error: "Score sheet too large" }, 413);
    const { op, w, p } = JSON.parse(body);
    const res = await fetch(url + "/rest/v1/rpc/rally_write", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        apikey: key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ actor, w, op, p: validate(op, p) }),
    });
    const data = await res.json();
    return res.ok
      ? reply({ id: data })
      : reply(
          {
            error:
              data.code === "P0001"
                ? data.message
                : "Could not save. Refresh and check this result.",
          },
          400,
        );
  } catch (e) {
    return reply(
      { error: e instanceof Error ? e.message : "Invalid score sheet" },
      400,
    );
  }
});
