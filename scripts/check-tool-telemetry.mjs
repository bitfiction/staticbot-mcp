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

test("an API call made inside a tool carries that invocation's id", async () => {
  const saved = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return new Response(JSON.stringify({ id: "fixture" }), {
      status: 200, headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const context = createDelegatedContext({ apiUrl: "https://api.example.invalid" }, {
      subject: "verified-subject", username: "fixture", email: "fixture@example.invalid",
      oauthClientId: "staticbot-claude-code", scopes: ["staticbot:read", "staticbot:write"],
    }, async () => "test-service-token");
    await connected(context, server => registerApiTool(server, "telemetry_api_header", "Fixture", {}, {
      title: "Fixture", readOnlyHint: false, destructiveHint: true, openWorldHint: true,
    }, async () => {
      await context.apiFetch("/api/v1/migrations", { method: "POST", body: JSON.stringify({ name: "fixture" }) });
      return apiToolResult({ id: "fixture" }, JSON.stringify);
    }), async client => {
      await client.callTool({ name: "telemetry_api_header", arguments: {} });
    });
    const apiCall = requests.find(request => request.url.endsWith("/api/v1/migrations"));
    const telemetry = requests.find(request => request.url.endsWith("/api/v1/mcp/tool-calls"));
    assert.ok(apiCall, "the tool's API request reached the API");
    assert.ok(telemetry, "the invocation was also recorded as telemetry");
    assert.match(apiCall.options.headers["X-Staticbot-Mcp-Tool-Call-Id"], /^[0-9a-f-]{36}$/);
    assert.equal(apiCall.options.headers["X-Staticbot-Mcp-OAuth-Client-Id"], "staticbot-claude-code");
    // One id per invocation: the change it caused and its own telemetry row agree.
    assert.equal(apiCall.options.headers["X-Staticbot-Mcp-Tool-Call-Id"], JSON.parse(telemetry.options.body).id);
  } finally { globalThis.fetch = saved; }
});

test("concurrent tool invocations in one request keep their own id", async () => {
  const saved = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, options) => {
    seen.push({ url, id: options.headers["X-Staticbot-Mcp-Tool-Call-Id"] });
    return new Response("{}", { status: 200 });
  };
  try {
    const context = createDelegatedContext({ apiUrl: "https://api.example.invalid" }, {
      subject: "verified-subject", username: "fixture", email: "fixture@example.invalid",
      oauthClientId: "staticbot-claude-code", scopes: ["staticbot:write"],
    }, async () => "test-service-token");
    const tick = () => new Promise(resolve => setTimeout(resolve, 1));
    const first = "11111111-1111-1111-1111-111111111111";
    const second = "22222222-2222-2222-2222-222222222222";
    await Promise.all([
      context.runWithToolCall(first, async () => {
        await tick();
        await context.apiFetch("/first", { method: "POST", body: "{}" });
      }),
      context.runWithToolCall(second, async () => {
        await context.apiFetch("/second", { method: "POST", body: "{}" });
        await tick();
      }),
    ]);
    await context.apiFetch("/outside-any-tool-call", { method: "POST", body: "{}" });
    assert.equal(seen.find(request => request.url.endsWith("/first")).id, first);
    assert.equal(seen.find(request => request.url.endsWith("/second")).id, second);
    // Nothing in scope outside a tool call: no borrowed id on a stray request.
    assert.equal(seen.find(request => request.url.endsWith("/outside-any-tool-call")).id, undefined);
  } finally { globalThis.fetch = saved; }
});
