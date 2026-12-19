import { X509Certificate } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const relation = "delegate_permission/common.handle_all_urls";
const app = "in.orbitat.rally";
const endpoint = "https://rally.orbitat.in/.well-known/assetlinks.json";
const file = new URL("../../public/.well-known/assetlinks.json", import.meta.url);

export function normalize(digest) {
  if (!/^(?:[0-9a-f]{64}|(?:[0-9a-f]{2}:){31}[0-9a-f]{2})$/i.test(digest))
    throw Error("Expected one SHA-256 signing certificate fingerprint");
  return digest.replaceAll(":", "").toUpperCase().match(/../g).join(":");
}

export function statements(fingerprint) {
  return [{
    relation: [relation],
    target: { namespace: "android_app", package_name: app,
      sha256_cert_fingerprints: [normalize(fingerprint)] },
  }];
}

export function check(data, fingerprint) {
  const expected = normalize(fingerprint);
  if (!Array.isArray(data) || !data.some(({ relation: relations, target }) =>
    Array.isArray(relations) && relations.includes(relation) &&
    target?.namespace === "android_app" && target.package_name === app &&
    Array.isArray(target.sha256_cert_fingerprints) &&
    target.sha256_cert_fingerprints.includes(expected)))
    throw Error("Missing release signing identity for " + app);
}

export async function checkLive(fingerprint, get = fetch) {
  const response = await get(endpoint, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (response.status !== 200 || response.redirected ||
      !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") || ""))
    throw Error("Association URL must return HTTP 200 application/json directly");
  check(await response.json(), fingerprint);
}

async function main([action, input]) {
  if (action === "generate" && input) {
    const cert = new X509Certificate(await readFile(input));
    if (/android debug/i.test(cert.subject) || Date.parse(cert.validTo) <= Date.now() ||
        Date.parse(cert.validFrom) > Date.now()) throw Error("Use a valid non-debug release certificate");
    await mkdir(new URL("./", file), {recursive: true});
    // Existing trust relationships must be reviewed explicitly instead of being overwritten.
    await writeFile(file, JSON.stringify(statements(cert.fingerprint256), null, 2) + "\n", {flag:"wx"});
    console.log("Created public/.well-known/assetlinks.json for", cert.fingerprint256);
  } else if (action === "verify" && input) {
    check(JSON.parse(await readFile(file, "utf8")), input);
    check(JSON.parse(await readFile(new URL("../../dist/.well-known/assetlinks.json", import.meta.url),"utf8")), input);
    await checkLive(input);
    console.log("Source, production build and live association match the APK.");
  } else throw Error("Use generate <public-release-certificate.der> or verify <APK SHA-256 certificate digest>");
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  await main(process.argv.slice(2));
