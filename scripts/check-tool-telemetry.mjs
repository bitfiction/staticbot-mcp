import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../dist/server/create-server.js";
import { registerApiTool, apiToolResult } from "../dist/server/api-tool.js";
import { createDelegatedContext } from "../dist/hosted/context.js";

async function connected(context, configure, run) {
  const server = createServer(context);
  configure?.(server);
  const client = new Client({ name: "telemetry-fixture", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  await client.connect(b);
  try { await run(client); } finally { await client.close(); await server.close(); }
}

test("one tool invocation is recorded once even when it makes multiple API requests", async () => {
  const observed = [];
  let requests = 0;
  const context = { toText: JSON.stringify, apiFetch: async () => { requests++; return {}; },
    recordToolCall: async call => { observed.push(call); } };
  await connected(context, server => registerApiTool(server, "telemetry_fixture", "Fixture", {}, { readOnlyHint: true },
    async () => { await context.apiFetch("/one"); await context.apiFetch("/two"); return apiToolResult({ ok: true }, JSON.stringify); }),
    async client => {
      assert.equal((await client.callTool({ name: "telemetry_fixture", arguments: {} })).isError, undefined);
    });
  assert.equal(requests, 2);
  assert.equal(observed.length, 1);
  assert.equal(observed[0].toolName, "telemetry_fixture");
  assert.equal(observed[0].failed, false);
  assert.equal(observed[0].readOnly, true);
  assert(observed[0].durationMs >= 0);
  assert.match(observed[0].id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(Object.keys(observed[0]).sort(), ["durationMs", "failed", "id", "readOnly", "toolName"]);
});

test("thrown errors and explicit MCP error results are failures and telemetry cannot replace them", async () => {
  for (const throws of [true, false]) {
    let observed;
    await connected({ toText: JSON.stringify, apiFetch: async () => ({}), recordToolCall: async call => {
      observed = call; throw new Error("telemetry unavailable");
    } }, server => registerApiTool(server, "telemetry_failure", "Fixture", {}, { readOnlyHint: false }, async () => {
      if (throws) throw new Error("original tool failure");
      return { isError: true, content: [{ type: "text", text: "original tool failure" }] };
    }), async client => {
      const result = await client.callTool({ name: "telemetry_failure", arguments: {} });
      assert.equal(result.isError, true);
      assert.match(result.content[0].text, /original tool failure/);
    });
    assert.equal(observed.failed, true);
    assert.equal(observed.readOnly, false);
  }
});

test("the guided workflow is tracked even though it has no API request", async () => {
  const observed = [];
  await connected({ apiFetch: async () => { throw new Error("not an API tool"); }, toText: JSON.stringify,
    recordToolCall: async call => { observed.push(call); } }, undefined, async client => {
    await client.callTool({ name: "get_guided_migration_workflow", arguments: {} });
  });
  assert.equal(observed.length, 1);
  assert.equal(observed[0].toolName, "get_guided_migration_workflow");
  assert.equal(observed[0].failed, false);
});

test("hosted telemetry uses verified actor headers and sends only bounded observation fields", async () => {
  const saved = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => { request = { url, options }; return new Response(null, { status: 204 }); };
  try {
    const context = createDelegatedContext({ apiUrl: "https://api.example.invalid" }, {
      subject: "verified-subject", username: "fixture", email: "fixture@example.invalid",
      oauthClientId: "staticbot-openai", scopes: ["staticbot:read"],
    }, async () => "test-service-token");
    const call = { id: "9a0ae4f0-d555-4cc7-a768-01f351a44e25", toolName: "get_account_status", readOnly: true, failed: false, durationMs: 12 };
    await context.recordToolCall(call);
    assert.equal(request.url, "https://api.example.invalid/api/v1/mcp/tool-calls");
    assert.equal(request.options.headers["X-Staticbot-Mcp-OAuth-Client-Id"], "staticbot-openai");
    assert.equal(request.options.headers["X-Staticbot-Actor-Subject"], "verified-subject");
    assert.deepEqual(JSON.parse(request.options.body), call);
  } finally { globalThis.fetch = saved; }
});

test("a stalled telemetry service token cannot block a successful tool or start a late request", { timeout: 5000 }, async () => {
  const saved = globalThis.fetch;
  let requests = 0;
  let resolveToken;
  const token = new Promise(resolve => { resolveToken = resolve; });
  globalThis.fetch = async () => { requests++; return new Response(null, { status: 204 }); };
  try {
    const context = createDelegatedContext({ apiUrl: "https://api.example.invalid" }, {
      subject: "verified-subject", username: "fixture", email: "fixture@example.invalid",
      oauthClientId: "staticbot-openai", scopes: ["staticbot:read"],
    }, () => token);
    await connected(context, undefined, async client => {
      const result = await client.callTool({ name: "get_guided_migration_workflow", arguments: {} });
      assert.notEqual(result.isError, true);
    });
    resolveToken("late-service-token");
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests, 0);
  } finally { globalThis.fetch = saved; }
});

test("hosted telemetry cancels unused response bodies", async () => {
  const saved = globalThis.fetch;
  let cancelled = false;
  globalThis.fetch = async () => new Response(new ReadableStream({ cancel() { cancelled = true; } }));
  try {
    const context = createDelegatedContext({ apiUrl: "https://api.example.invalid" }, {
      subject: "verified-subject", username: "fixture", email: "fixture@example.invalid",
      oauthClientId: "staticbot-openai", scopes: ["staticbot:read"],
    }, async () => "test-service-token");
    await context.recordToolCall({ id: "9a0ae4f0-d555-4cc7-a768-01f351a44e25", toolName: "get_account_status", readOnly: true, failed: false, durationMs: 12 });
    assert.equal(cancelled, true);
  } finally { globalThis.fetch = saved; }
});
