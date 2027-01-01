import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../dist/server/create-server.js";

const id = "00000000-0000-4000-8000-000000000911";
const expectedRunId = "00000000-0000-4000-8000-000000000912";
const review = { jobId: "00000000-0000-4000-8000-000000000913", reason: "NATIVE_CONTENT_CONFLICT" };
const requests = [];
let unavailable = false;
const server = createServer({
  apiFetch: async (path, options = {}) => {
    requests.push({ path, ...options });
    if (path.endsWith("/sync-runs/" + expectedRunId)) return { status: "PAUSED_FOR_REVIEW", nativeReview: review };
    if (unavailable) throw new Error("404 unsupported route");
    return { id, frontendApprovalLevel: "AUTO_APPROVE", backendApprovalLevel: "AUTO_APPROVE_ALL" };
  },
  toText: JSON.stringify,
});
const client = new Client({ name: "sync-approval-contract", version: "1.0.0" }, { capabilities: {} });
const [ct, st] = InMemoryTransport.createLinkedPair();
await server.connect(st);
try {
  await client.connect(ct);
  const tools = await client.listTools();
  assert.equal(tools.tools.find(t => t.name === "set_connected_project_sync_approvals").annotations.destructiveHint, true);
  const missing = await client.callTool({ name: "set_connected_project_sync_approvals", arguments: { id, resumeWaitingRun: true } });
  assert.equal(missing.isError, true);
  assert.equal(requests.length, 0, "no resume request without the reviewed run's identity");
  const result = await client.callTool({ name: "set_connected_project_sync_approvals", arguments: {
    id, backendApprovalLevel: "AUTO_APPROVE_ALL", resumeWaitingRun: true, expectedRunId,
  } });
  assert.notEqual(result.isError, true);
  assert.equal(requests[0].path, `/api/v1/connected-projects/${id}/sync-approvals`);
  assert.equal(requests[0].method, "PUT");
  assert.equal(JSON.parse(requests[0].body).expectedRunId, expectedRunId);
  const save = await client.callTool({ name: "set_connected_project_sync_approvals", arguments: { id, backendApprovalLevel: "REVIEW_EVERY_CHANGE" } });
  assert.notEqual(save.isError, true);
  assert.equal(JSON.parse(requests[1].body).resumeWaitingRun, undefined);
  const run = await client.callTool({ name: "get_sync_run", arguments: { projectId: id, runId: expectedRunId } });
  assert.deepEqual(run.structuredContent.result.nativeReview, review);
  const args = { projectId: id, runId: expectedRunId, jobId: review.jobId };
  const name = "recheck_native_migration";
  const before = requests.length;
  for (const invalid of [args, { ...args, confirmed: false }, { ...args, confirmed: true, jobId: "invalid" }]) {
    assert.equal((await client.callTool({ name, arguments: invalid })).isError, true);
  }
  assert.equal(requests.length, before);
  const retry = () => client.callTool({ name, arguments: { ...args, confirmed: true } });
  assert.notEqual((await retry()).isError, true);
  const route = `/api/v1/connected-projects/${id}/sync-runs/${expectedRunId}/recheck-native/${review.jobId}`;
  assert.deepEqual(requests.slice(before), [{ path: route, method: "POST" }]);
  unavailable = true;
  assert.equal((await retry()).isError, true);
  assert.deepEqual(requests.slice(before + 1), [{ path: route, method: "POST" }], "no fallback on an older app");
  console.log("Sync approvals and native history recheck contracts passed");
} finally {
  await client.close();
  await server.close();
}
