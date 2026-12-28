import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ToolContext } from "../context.js";
import { apiToolResult, registerApiTool } from "../server/api-tool.js";

const id = z.string().uuid().describe("Connected project ID");
const expectedState = z.string().regex(/^[0-9a-f]{64}$/).describe(
  "Exact stateVersion from the cutover inspection the user approved; never invent or refresh it silently",
);

export function registerCutoverTools(server: McpServer, { apiFetch, toText }: ToolContext): void {
  registerApiTool(server, "get_connected_project_cutover",
    "Read retained Switch-tab evidence: whether the live app was observed on its migrated backend, late source " +
    "changes, copy options, conflicts and exact source/target/copy-window scope. This never scans, checks, copies " +
    "or marks conflicts reviewed. Unknown or truncated evidence is not proof that the source is quiet. " +
    "Counts describe source writes, not confirmed missing target data. Present source, targetProjectRef, " +
    "copiedThrough, copyFinishedAt and the selected mode's confirmation before proposing a copy. " +
    "stateVersion is an optimistic snapshot, not approval or an authorization credential.",
    { id }, { title: "Get connected project cutover", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ id }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/cutover`), toText));

  registerApiTool(server, "check_connected_project_cutover",
    "Check the live website and old backend for changes after migration. Starts a guarded website scan, " +
    "reads bounded source timestamps/new accounts and records evidence; configured workspace notifications " +
    "may be sent. Never copies data or resolves conflicts. Poll get_connected_project_cutover while checking. " +
    "Preserve unknown, unreadable, incomplete and access-blocked results. The check does not cover deletions, " +
    "files, existing account changes or external systems, and cannot bypass a target website's access controls. " +
    "Once Staticbot serves the app on its go-live domain, that domain is the address checked. Pass liveUrl only when " +
    "the user names the address their customers use; it becomes the migration's live address.",
    { id, liveUrl: z.string().url().max(2048).optional()
        .describe("The live app's address, only when the user named it; omit to check the address Staticbot watches") },
    { title: "Check connected project cutover", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    async ({ id, liveUrl }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/cutover/check`,
      liveUrl ? { method: "POST", body: JSON.stringify({ liveUrl }) } : { method: "POST" }), toText));

  registerApiTool(server, "copy_connected_project_late_changes",
    "Copy late Base44 changes into the project's migrated Supabase after explicit user approval. First inspect " +
    "get_connected_project_cutover, present the exact source, targetProjectRef, copiedThrough/copyFinishedAt " +
    "and selected copy option's confirmation, and copy stateVersion verbatim to expectedState. " +
    "INSERT_ONLY leaves differing target records for review. FULL_UPDATE overwrites them with current Base44 " +
    "values, including changes made in Supabase. The worker reads current source records after the approved " +
    "lower bound, not a frozen set of the observed rows. Missing accounts may be created and need password " +
    "resets; existing accounts are unchanged, nothing is deleted, and webhooks/API clients are not moved. " +
    "A 409 requires fresh inspection and fresh approval; never replace expectedState automatically. " +
    "A 202 only queues work: follow get_sync_run and inspect cutover results. Never retry a timed-out or " +
    "unknown outcome automatically, and never mark conflicts reviewed merely because the copy completed.",
    { id, mode: z.enum(["INSERT_ONLY", "FULL_UPDATE"]), expectedState,
      confirmed: z.literal(true).describe("Explicit approval of this source, target, copy window and selected mode") },
    { title: "Copy connected project late changes", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    async ({ id, ...body }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/cutover/copy`,
      { method: "POST", body: JSON.stringify(body) }), toText));

  registerApiTool(server, "mark_cutover_conflicts_reviewed",
    "Record that the user reviewed and settled the exact last copy's conflicts, or deliberately kept Supabase's " +
    "versions. Inspect get_connected_project_cutover, present the copy run, conflicts, copy window and " +
    "copy.reviewConfirmation, and obtain explicit confirmation that the conflicts were handled. If " +
    "conflictsTruncated is true, the user must review the remaining conflicts in the dashboard; never treat " +
    "a partial list as complete. Forward " +
    "stateVersion verbatim as expectedState. This advances Staticbot's watch window past that copy; " +
    "it does not merge, repair or verify database records. Never attest review on the user's behalf or chain " +
    "this automatically after a copy. A changed-state 409 requires fresh inspection and approval. " +
    "Never retry a timed-out or unknown outcome automatically.",
    { id, expectedState, confirmed: z.literal(true).describe("The user explicitly confirmed review of this copy's conflicts") },
    { title: "Mark cutover conflicts reviewed", readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    async ({ id, ...body }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/cutover/conflicts/reviewed`,
      { method: "POST", body: JSON.stringify(body) }), toText));

  registerApiTool(server, "get_data_comparison",
    "Read the latest Base44-to-Supabase data comparison of a migrated Base44 project: the comparable " +
    "tables, the latest run's status and its per-table counts (base44, supabase, identical, missing, " +
    "different, supabaseOnly, needsReview). Records, field names and values are never returned; records " +
    "stay in the browser at browserUrl. The counts cover table data only: user accounts are not compared, " +
    "files are compared by link, not content, access rules, functions and sign-in are not checked, and " +
    "records written after the comparison started may be missing from the counts. supabaseOnly is not an " +
    "error: it can be a new record or one deleted from Base44. There is no ready-to-go-live verdict; read " +
    "limitations aloud so the user knows what the counts do not cover. unavailableReason names the fix " +
    "(reconnect Base44 or Supabase) when a comparison cannot start. canStart follows the signed-in person's " +
    "role, not your access. Reading changes nothing, including a comparison still running; poll this after " +
    "start_data_comparison returns a runId.",
    { id }, { title: "Get data comparison", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ id }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/data-comparisons`), toText));

  registerApiTool(server, "start_data_comparison",
    "Start a read-only comparison of every table the migration imported, or the named ones, between " +
    "Base44 and the project's migrated Supabase. It changes no records, but holds the project while it " +
    "runs: other project operations are refused and queued syncs wait, and a second start returns 409 — " +
    "inspect the current run with get_data_comparison instead of retrying. Tell the user a comparison is " +
    "starting and what it holds up. Returns 202 with a runId, not a result; poll get_data_comparison until " +
    "the latest run completes. Starting needs write access and the person's role must allow it: canStart " +
    "follows the person's role and can be true for an assistant that may only read, so it is not proof " +
    "that you may start.",
    { id, entities: z.array(z.string().min(1)).min(1).max(200).optional()
        .describe("Tables to compare, only when the user named them; omit to compare every imported table") },
    { title: "Start data comparison", readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    async ({ id, entities }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/data-comparisons`,
      entities ? { method: "POST", body: JSON.stringify({ entities }) } : { method: "POST" }), toText));
}
