import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../dist/server/create-server.js";

const id = "00000000-0000-4000-8000-000000000921";
const calls = [];
let answers = [];
const answer = (stage, inProgress) => ({ change: { stage, inProgress, pollAfterMs: inProgress ? 1000 : null } });
const server = createServer({
  toText: JSON.stringify,
  apiFetch: async (path, options = {}) => {
    calls.push({ path, method: options.method ?? "GET" });
    const next = answers.length > 1 ? answers.shift() : answers[0];
    if (next instanceof Error) throw next;
    return structuredClone(next);
  },
});
const client = new Client({ name: "change-status-contract", version: "1" }, { capabilities: {} });
const [a, b] = InMemoryTransport.createLinkedPair();
const follow = async (args, replies) => {
  answers = replies;
  calls.length = 0;
  return client.callTool({ name: "get_change_status", arguments: { id, ...args } });
};
const stage = result => result.structuredContent.result.change.stage;
try {
  await server.connect(b);
  await client.connect(a);
  const tool = (await client.listTools()).tools.find(t => t.name === "get_change_status");
  assert.equal(tool.annotations.readOnlyHint, true);
  assert.equal(tool.inputSchema.properties.waitSeconds.default, 45,
    "Default waiting must leave time inside the SDK's 60-second request timeout");

  let result = await follow({ commit: "ABC1234", branch: "feature/a&b", waitSeconds: 0 }, [answer("WAITING", true)]);
  assert.equal(stage(result), "WAITING");
  assert.equal(calls.length, 1, "No waiting when asked not to");
  assert.deepEqual(calls[0], { method: "GET",
    path: `/api/v1/connected-projects/${id}/change-status?commit=ABC1234&branch=feature%2Fa%26b` });

  result = await follow({ branch: "main", waitSeconds: 10 },
    [answer("WAITING", true), answer("WAITING", true), answer("BUILDING", true), answer("PREVIEW_READY", false)]);
  assert.equal(stage(result), "BUILDING", "Returns when the stage changes, so the user hears about it");
  assert.equal(calls.length, 3);

  result = await follow({ branch: "main" }, [answer("NOT_PICKED_UP", false)]);
  assert.equal(calls.length, 1, "Nothing is coming, so nothing is waited for");

  result = await follow({ branch: "main", waitSeconds: 10 }, [answer("BUILDING", true), new Error("network")]);
  assert.notEqual(result.isError, true, "A failed re-read keeps the last answer");
  assert.equal(stage(result), "BUILDING");

  const started = Date.now();
  result = await follow({ branch: "main", waitSeconds: 3 }, [answer("BUILDING", true)]);
  assert(Date.now() - started < 3500, "Never waits past waitSeconds");
  assert.equal(stage(result), "BUILDING");

  assert.equal((await follow({}, [answer("LIVE", false)])).isError, true, "A commit or a branch is required");
  assert.equal((await follow({ commit: "not a sha" }, [answer("LIVE", false)])).isError, true);
  assert.equal(calls.length, 0);
  console.log("Change status contract passed: bounded waiting, early return, kept answers");
} finally {
  await client.close();
  await server.close();
}
