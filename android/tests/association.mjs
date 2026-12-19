import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { check, checkLive, normalize, statements } from "../scripts/assetlinks.mjs";

test("Digital Asset Links require the exact package, relation and certificate", async () => {
  const digest = "ab".repeat(32);
  assert.equal(normalize(digest), Array(32).fill("AB").join(":"));
  const data = statements(digest);
  check(data, digest);
  assert.throws(() => check(data, "cd".repeat(32)));
  assert.throws(() => check(data, "invalid"));
  assert.throws(() => check([{...data[0],relation:[]}], digest));
  data[0].target.package_name += ".preview";
  assert.throws(() => check(data, digest));
});

test("Verification rejects redirects, SPA HTML, invalid JSON and error statuses", async () => {
  const digest = "01".repeat(32);
  const body = JSON.stringify(statements(digest));
  await checkLive(digest, async (url, options) => {
    assert.equal(url,"https://rally.orbitat.in/.well-known/assetlinks.json");
    assert.equal(options.redirect, "error");
    return Response.json(statements(digest));
  });
  for (const [status, type, value] of [[200,"text/html",body],[302,"application/json",body],
      [404,"application/json",body],[200,"application/json","<html>"]]) {
    await assert.rejects(checkLive(digest, async () =>
      new Response(value,{status,headers:{"content-type":type}})));
  }
});

test("Gradle wrapper has the official 8.13 checksum", async () => {
  const jar = await readFile("android/gradle/wrapper/gradle-wrapper.jar");
  assert.equal(createHash("sha256").update(jar).digest("hex"),
    "81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f");
});
