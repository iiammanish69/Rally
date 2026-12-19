import test from "node:test";
import assert from "node:assert/strict";
import {
  standaloneLink,
  appOrigin,
  callbackMessage,
  resolveAppOrigin,
  appLink,
} from "../src/oauth.ts";
test("standalone sign-in opens production, preserves invite and excludes OAuth secrets", () => {
  const invite = "#/invite/11111111-1111-4111-8111-111111111111";
  assert.equal(standaloneLink(invite), appOrigin + "/" + invite);
  for (const hash of [
    "#access_token=secret",
    "#/invite/https://example.invalid",
    "#/",
  ])
    assert.equal(standaloneLink(hash), appOrigin + "/");
});
test("OAuth failures render safe retry instructions for query and fragment callbacks", () => {
  assert.match(callbackMessage("?error=access_denied", ""), /cancelled/);
  assert.match(callbackMessage("", "#error_description=secret"), /Start again/);
  assert.equal(callbackMessage("", "#/teams"), "");
});
test("links and OAuth callbacks are local to the current deployment by default", () => {
  assert.equal(standaloneLink(""), appOrigin + "/");
  for (const route of ["invite/abc", "public/abc", "public/abc/matches/def"])
    assert.equal(appLink(route), appOrigin + "/#/" + route);
  assert.equal(resolveAppOrigin(undefined, "http://localhost:5173"), "http://localhost:5173");
  assert.equal(resolveAppOrigin("https://demo.example.invalid/", "http://localhost:5173"), "https://demo.example.invalid");
  for (const value of ["javascript:alert(1)", "https://demo.example.invalid/path",
    "https://anonymous:password@demo.example.invalid", "https://demo.example.invalid/?secret=fixture"])
    assert.throws(() => resolveAppOrigin(value, appOrigin));
});
