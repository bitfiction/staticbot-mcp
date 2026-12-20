// Public discovery only. Never send credentials or register a client during preflight.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = JSON.parse(readFileSync(new URL("../plugins/mistral/mcp.json", import.meta.url), "utf8"));
const server = config.mcpServers.staticbot.url;
assert.equal(server, "https://mcp.staticbot.dev/mcp");
const issuer = "https://app.staticbot.dev/auth/realms/staticbot";
const options = () => ({ redirect: "error", signal: AbortSignal.timeout(15000) });

const response = await fetch(server, {
  ...options(),
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
  body: JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: {
      protocolVersion: "2025-06-18", capabilities: {},
      clientInfo: { name: "staticbot-preflight", version: "1.0" },
    },
  }),
});
assert.equal(response.status, 401);
const challenge = response.headers.get("www-authenticate") ?? "";
assert.match(challenge, /^Bearer /i);
const metadataUrl = challenge.match(/\bresource_metadata="([^"]+)"/i)?.[1];
assert.equal(metadataUrl, new URL("/.well-known/oauth-protected-resource", server).href);

async function metadata(url) {
  const result = await fetch(url, options());
  assert.equal(result.status, 200, url);
  return result.json();
}
const resource = await metadata(metadataUrl);
assert.equal(resource.resource, server);
assert(resource.authorization_servers.includes(issuer));
const oidc = await metadata(issuer + "/.well-known/openid-configuration");
assert.equal(oidc.issuer, issuer);
for (const endpoint of [oidc.authorization_endpoint, oidc.token_endpoint, oidc.jwks_uri]) {
  assert.equal(new URL(endpoint).protocol, "https:");
}
assert(oidc.response_types_supported.includes("code"));
assert(oidc.code_challenge_methods_supported.includes("S256"));
for (const scope of ["staticbot:read", "staticbot:write"]) {
  assert(resource.scopes_supported.includes(scope), `Missing resource scope ${scope}`);
  assert(oidc.scopes_supported.includes(scope), `Missing issuer scope ${scope}`);
}
console.log("Production HTTPS, 401 Bearer challenge, resource and OIDC discovery passed.");
console.log("Issuer advertises registration:", Boolean(oidc.registration_endpoint),
  "offline_access:", oidc.scopes_supported.includes("offline_access"));
