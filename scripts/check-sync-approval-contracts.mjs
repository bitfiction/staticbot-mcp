import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../dist/server/create-server.js";

const id = "00000000-0000-4000-8000-000000000911";
const expectedRunId = "00000000-0000-4000-8000-000000000912";
const requests = [];
const server = createServer({
  apiFetch: async (path, options = {}) => {
    requests.push({ path, ...options });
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
  console.log("Sync approval contracts passed: exact run identity, destructive annotation, save-only behavior");
} finally {
  await client.close();
  await server.close();
}
