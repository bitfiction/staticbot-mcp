import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../dist/server/create-server.js";

const id = "00000000-0000-4000-8000-000000000911";
const reportId = "00000000-0000-4000-8000-000000000912";
const base = `/api/v1/connected-projects/${id}/bug-reports`;
const calls = [];
let pollStatus = "SIGNATURE_MATCHED";
let failPolling = false;
const saved = { report: { id: reportId, status: "NEW" }, browserUrl: `https://app.example/connected-projects/${id}`, pollAfterMs: 1000 };
const server = createServer({
  toText: JSON.stringify,
  apiFetch: async (path, options = {}) => {
    calls.push({ path, method: options.method ?? "GET", body: options.body ? JSON.parse(options.body) : null });
    if (path === base && options.method === "POST") return structuredClone(saved);
    if (path === base) return { enabled: true, reports: [saved.report] };
    if (path === `${base}/${reportId}`) {
      if (failPolling) throw new Error("transient read failure");
      return { ...saved, report: { id: reportId, status: pollStatus, cause: "Known issue" } };
    }
    if (path === `${base}/${reportId}/fix-preview` || path === `${base}/${reportId}/fix-verification`) return { canPrepare: true, priceCredits: 5 };
    throw new Error(`Unexpected request: ${path}`);
  },
});
const client = new Client({ name: "bug-report-contract", version: "1" }, { capabilities: {} });
const [a, b] = InMemoryTransport.createLinkedPair();
try {
  await server.connect(b);
  await client.connect(a);
  const { tools } = await client.listTools();
  assert.equal(tools.find(t => t.name === "report_app_bug").annotations.readOnlyHint, false);
  assert.equal(tools.find(t => t.name === "report_app_bug").inputSchema.properties.waitSeconds.default, 45,
    "Default polling budget must leave time inside the SDK's 60-second request timeout");
  assert.equal(tools.find(t => t.name === "get_bug_report").annotations.readOnlyHint, true);

  const file = async (overrides = {}) => client.callTool({ name: "report_app_bug", arguments: {
    id, symptomText: "Cannot see my records", waitSeconds: 0, ...overrides,
  } });
  let result = await file();
  assert.notEqual(result.isError, true);
  assert.equal(result.structuredContent.result.report.id, reportId);
  assert.equal(result.structuredContent.result.report.status, "NEW");
  assert.equal(calls.at(-1).method, "POST");
  assert.equal(calls.at(-1).body.allowAiDiagnosis, false, "No inferred consent to spend credits");

  result = await file({ allowAiDiagnosis: true, whenNoticed: "2026-12-04T10:00:00Z" });
  assert.equal(calls.at(-1).body.allowAiDiagnosis, true);
  assert.equal(calls.at(-1).body.whenNoticed, "2026-12-04T10:00:00Z");
  const before = calls.length;
  result = await file({ symptomText: "x".repeat(4001) });
  assert.equal(result.isError, true);
  assert.equal(calls.length, before);

  result = await file({ waitSeconds: 3 });
  assert.equal(result.structuredContent.result.report.status, "SIGNATURE_MATCHED");
  assert.equal(calls.at(-1).path, `${base}/${reportId}`);
  failPolling = true;
  const postCount = calls.filter(c => c.method === "POST").length;
  result = await file({ waitSeconds: 3 });
  assert.notEqual(result.isError, true, "Filing succeeded even if polling failed");
  assert.equal(result.structuredContent.result.report.id, reportId);
  assert.equal(result.structuredContent.result.browserUrl, saved.browserUrl);
  assert.equal(calls.filter(c => c.method === "POST").length, postCount + 1, "Never automatically file twice");
  failPolling = false;

  await client.callTool({ name: "get_bug_report", arguments: { id, reportId } });
  assert.equal(calls.at(-1).path, `${base}/${reportId}`);
  await client.callTool({ name: "get_bug_report", arguments: { id } });
  assert.equal(calls.at(-1).path, base);
  assert.equal(calls.at(-1).method, "GET");
  await client.callTool({ name: "get_bug_fix_preview", arguments: { id, reportId } });
  assert.equal(calls.at(-1).method, "GET");
  const prepare = { id, reportId, acceptedPriceCredits: 5, acknowledgeSharedBackend: true };
  result = await client.callTool({ name: "prepare_bug_fix_preview", arguments: prepare });
  assert.notEqual(result.isError, true);
  assert.equal(calls.at(-1).body.acceptedPriceCredits, 5);
  const count = calls.length;
  result = await client.callTool({ name: "prepare_bug_fix_preview", arguments: { ...prepare, acknowledgeSharedBackend: false } });
  assert.equal(result.isError, true); assert.equal(calls.length, count);
  result = await client.callTool({ name: "record_bug_fix_check", arguments: { id, reportId, changeId: reportId, publishCommitSha: "sha", fixed: false, liveAppChecked: true } });
  assert.notEqual(result.isError, true);
  assert.equal(calls.at(-1).body.fixed, false);
  result = await client.callTool({ name: "record_bug_fix_check", arguments: { id, reportId, changeId: reportId, publishCommitSha: "sha", fixed: true, liveAppChecked: false } });
  assert.equal(result.isError, true);
  console.log("Bug report contracts passed: explicit consent, bounded wait, saved-ID recovery, reads and validation");
} finally { await client.close(); await server.close(); }
