import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { ToolContext } from "../context.js";
import { apiToolResult, registerApiTool } from "../server/api-tool.js";
import { findSecretLikeKeys, secretLikeKeysError } from "../secret-policy.js";

/**
 * Registered on every transport. Bodies are unchanged from the original single-file server; the only
 * difference is that apiFetch and toText now arrive per call rather than closing over module state,
 * which is what lets one registry serve both the API-key stdio server and the hosted OAuth one.
 */
export function registerMigrationTools(server: McpServer, { apiFetch, toText }: ToolContext): void {
// ─── Migrations ──────────────────────────────────────────────────────────────

registerApiTool(server,
  "list_migrations",
  "List all migrations. Optionally filter by status. Migrations orchestrate moving a full project (database, auth, storage, edge functions) from a source platform (Lovable, Bolt, Firebase, Base44) to target Supabase infrastructure.",
  {
    status: z.enum(["PENDING", "IN_PROGRESS", "PAUSED_FOR_APPROVAL", "PAUSED_FOR_USER_ACTION", "PAUSED_BY_USER", "COMPLETED", "COMPLETED_WITH_ERRORS", "FAILED", "ARCHIVED"]).optional().describe("Filter by migration status"),
  },
  { title: "List migrations", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ status }) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    const data = await apiFetch(`/api/v1/migrations${qs}`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "get_migration_overview",
  "Read a lightweight migration overview. Prefer this for routine status polling; respect pollAfterMs (0 means stop) " +
  "and compare version to detect overview changes. Returns phase/job counts, a bounded list of jobs needing attention, " +
  "saved discovery report metadata/blockers, executionCompatibility, and independent preview status. " +
  "No inventory, SQL, job inputs/outputs or history is loaded. No source probe, report capture, approval or writes occur. " +
  "The saved report summary is not a current approval candidate. Before acting or explaining a waiting choice, " +
  "read get_migration and, as appropriate, get_migration_jobs or get_migration_discovery_report for the full context. " +
  "All existing detailed tools remain available. Never infer a gate choice or approval from this summary. " +
  "If overview.migration.executionCompatibility.locked is true, stop migration mutations; overview.preview has an independent lifecycle.",
  { id: z.string().uuid().describe("Migration ID") },
  { title: "Get migration overview", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => apiToolResult(await apiFetch(`/api/v1/migrations/${id}/overview`), toText),
);

registerApiTool(server,
  "get_migration",
  "Read stored status, phases, gates, and next-action guidance for the selected migration. Use get_migration_overview " +
  "for routine status polling. The response describes separate actions the user can take.\n\n" +
  "For missing original source-snapshot metadata on a paused migration, inspect get_migration_source_recovery. " +
  "Restore only the eligible revision and commit with restore_migration_source_snapshot after explicit approval. " +
  "Restoration never resumes or retries work and cannot bypass an execution lock.\n\n" +
  "The response includes each migration phase’s status, sourceType, targetType, and packageAvailable (true once the downloadable zip is ready — fetch via download_package).\n\n" +
  "**Execution compatibility:** check `executionCompatibility.locked` before routing any action. If true, stop execution polling and all migration mutations, even when status is IN_PROGRESS and pendingAction is null. Show `executionCompatibility.message` or `blockedReason`. Reports, job history and previews remain readable. Start a new migration with fresh discovery; prefer a clean target when the old run made writes. Never upgrade/reset version pins or try legacy confirm/resume/retry paths. Hosting and Continuous Sync have independent lifecycles.\n\n" +
  "**Self-navigating:** the response includes a `pendingAction` field that tells you the next action to take. New pre-flight states are explicit: REVIEW_TARGET_CONFLICTS → present `targetConflictReport`, then either call clean_migration_target after destructive confirmation or call confirm_migration only after the user explicitly declines cleanup; WAIT_FOR_TARGET_CLEANUP → poll; RETRY_TARGET_CLEANUP → call retry_migration_job (never skip cleanup); RESOLVE_TARGET_CAPACITY → the target database ran out of room mid-import: present preFlightGate.targetCapacity (plan, size, the stopped job and its remediation — Supabase billing changes the user must agree to), then call recheck_migration_gate once space is added; the stopped job continues after its last imported row. Use PROCEED_ANYWAY via confirm_migration only if the user accepts losing the remaining rows, and never retry the job directly; CHOOSE_MIGRATION_STRATEGY → present `preFlightGate.actions` and consequences, then call confirm_migration with the selected gateChoice, except a RECHECK_* action, which goes to recheck_migration_gate. FIX_SOURCE_PAIRING → the repository and the chosen Base44 app don't look like they belong together (preFlightGate.triggeringSignals lists what the repository uses and what the app has). Nothing was copied, and confirm_migration refuses everything except the card's one action. Show the signals, ask the user which side is right, and offer to create a new migration with the matching pair (list_base44_apps with the templateId suggests the app). Only if the user says they belong together and confirms the action's `acknowledgement`, call confirm_migration with gateChoice USE_REPOSITORY_ANYWAY; never send it on your own judgment. RESUME → the migration is paused and waiting on a person: tell the user what it is waiting for and call resume_migration once they agree (never resume a migration they paused without asking). PROVIDE_BASE44_SECRETS / PROVIDE_SECRETS → the step takes the values of the customer's own third-party credentials (Base44 app secrets; for Lovable/Supabase sources, the ones the source could not supply), so it is resolved in a browser and NOT by a tool: `endpoint` is null, `url` opens the migration's App secrets tab, and `detail` is written to be shown to the user verbatim. Give them the URL, keep polling, and do not ask for the secret values in the conversation — no tool accepts them and the API refuses them over this connection. Saving in that tab continues the migration; get_app_secrets shows which are still missing. PROVIDE_SECRETS blocks nothing (the migration and preview keep going), so another step is reported first when one is waiting. When every secret already has a value, the same step comes back as COMPLETE_MANUAL_JOB: call complete_migration_job to continue it — no values are sent. CONFIRM → fetch get_migration_discovery_report, present its proposed work, unknown coverage, findings and approvalBlockers, then pass its exact revisionId as approvedRevisionId only after the user explicitly approves starting writes to the target. On a stale-plan 409, fetch the changed report and obtain approval again; never silently substitute a new revision. An already approved, execution-compatible resume does not need another revision. An answered CHOOSE_MIGRATION_STRATEGY question is not approval to start. REVIEW_PHASE (GUARDED migrations) → the migration stopped before a phase: show the job's `title`, `body` and `job_summary` (get_migration_jobs → inputData) and call complete_migration_job only when the user says to continue. REVIEW_DATA_ACCESS (GUARDED Base44 migrations) → show the job's `entities` and `options` and pass the user's choice to complete_migration_job as accessDefault/accessOverrides; never pick for them. ENABLE_CONTINUOUS_SYNC → the migration's last step: ask whether the user keeps building in their AI builder and, if so, which mode; call enable_continuous_sync with their choice, or skip_migration_job on the step if they don't want it. When its `endpoint` is the skip route, sync can't work for this migration: relay `detail` and skip once they agree. RETRY_OR_SKIP on a failed RESTORE_OFFICIAL_EXPORT → read the job's error; a connection or sign-in failure is repaired with reconnect_migration_target_database (after the user agrees to the new database password), then retry_migration_job. Never skip that restore. UNKNOWN_GATE → a step only the dashboard can finish: `endpoint` is null; give the user `url` and keep polling. When `pendingAction.detail` is present, show it to the user. Other types: RETRY_OR_SKIP, RESOLVE_SCHEMA_GAP, CHOOSE_BACKEND_SWITCHOVER, CHOOSE_DATA_IMPORT_METHOD, CHOOSE_FRONTEND_DEPLOY, COMPLETE_MANUAL_JOB (the manual data import steps too: complete them only on the user's word). When `pendingAction` is null, poll only while the status is flowing.\n\n" +
  "`gatingLevel` says how often the migration stops for the user: GUARDED (the default for migrations created through this connection) stops at every choice, before every phase, and asks who can see data that has no access rules; STREAMLINED takes recommended options but still requires initial discovery-plan approval and stops when it cannot continue safely. Every stop is the user's decision — relay it; do not complete it on their behalf. Change the level only when the user asks, with set_migration_gating_level.\n\n" +
  "The response exposes `preFlightGate` with backend-authored labels, consequences, export files, and the accepted choice IDs. It also exposes `targetConflictReport` with conflicting objects, cleanup scopes, `confirmationProjectRef`, and endpoint paths. Present these fields instead of inventing or defaulting a choice.\n\n" +
  "The response also includes `failureBanner` with categorised error info (category, title, body, severity, actionable, followupNote, retryable) when a job has a categorised failure. Use this to present richer error feedback. When `retryable=false`, prefer skip_migration_job or an AI-assisted fix over repeating deterministic SQL that will fail again — but check the job's `skipGuard` first, because a guarded job breaks the migration if skipped and needs the user's explicit approval; `retryable=null` means the cause may be environmental.\n\n" +
  "The `support` field reports whether this migration is SELF_SERVICE, SUPPORTED, or SUPPORT_WINDOW_ENDED, together with available human-support contact details. `consultationUrl` is returned only for SUPPORTED migrations and books the optional consultation already included in that migration's existing support entitlement; it is never a purchase, checkout, or upgrade route. When support is active, use those routes for human escalation instead of implying the MCP itself provides human support. Purchase and operator-grant actions are intentionally unavailable through MCP.\n\n" +
  "**Polling Phase 7 (Backend Switchover):** the response also includes `previewDeployment` (null until Phase 7 provisions one) with its own independent status. Important: the migration itself can be marked COMPLETED while `previewDeployment.status` is still IN_PROGRESS — the preview Terraform applies in the background. When babysitting a migration toward 'live preview ready', also poll `previewDeployment.status` until it reaches COMPLETED. Treat anything other than COMPLETED/FAILED/ABORTED/DESTROYED/CLEANED_UP as 'still progressing'. Use `previewDeployment.createdAt` to compute elapsed time so you can give the user a sense of progress without spamming this endpoint — use get_migration_overview and its pollAfterMs for routine status polling.",
  {
    id: z.string().uuid().describe("Migration ID"),
  },
  { title: "Get migration", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/migrations/${id}`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "get_migration_source_recovery",
  "Check whether a paused migration can restore the original source snapshot recorded in its approved plan. " +
  "Returns eligible, revisionId, commitSha and message. Present the exact revision and commit before proposing " +
  "restore_migration_source_snapshot. An ineligible result must remain a refusal; do not choose another commit, " +
  "change version pins or bypass an execution lock. Reading never verifies Git, restores, resumes or retries work.",
  { id: z.string().uuid().describe("Migration ID") },
  { title: "Get migration source recovery", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => apiToolResult(await apiFetch(`/api/v1/migrations/${id}/source-recovery`), toText),
);

registerApiTool(server,
  "restore_migration_source_snapshot",
  "Restore missing source-snapshot metadata from the migration's existing approved plan. First call " +
  "get_migration_source_recovery and show its eligible revisionId and commitSha. Obtain explicit approval " +
  "for that exact snapshot, then copy both values verbatim and set confirmed=true. The backend verifies " +
  "the original Git commit and retains completed work and the approved plan. It never selects the newest " +
  "branch commit, bypasses an execution lock, approves target writes, re-prepares, resumes or retries. " +
  "If recovery is refused or the snapshot changed, inspect again; never substitute a new revision or commit " +
  "automatically. Review and authorize any failed-job retry separately. Credentials remain server-side.",
  { id: z.string().uuid().describe("Migration ID"),
    revisionId: z.string().uuid().describe("Exact approved revisionId from get_migration_source_recovery"),
    commitSha: z.string().regex(/^[0-9a-fA-F]{40}$/).describe("Exact 40-character commitSha from get_migration_source_recovery"),
    confirmed: z.literal(true).describe("Explicit user approval of the displayed original revision and commit") },
  { title: "Restore migration source snapshot", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async ({ id, revisionId, commitSha }) => apiToolResult(await apiFetch(`/api/v1/migrations/${id}/source-recovery`, {
    method: "POST", body: JSON.stringify({ revisionId, commitSha }),
  }), toText),
);

registerApiTool(server,
  "get_migration_live_site",
  "Read the migration's stored live-site scan. A null result means no live URL has been checked. " +
  "For QUEUED/RUNNING wait pollAfterMs and read again; failures are terminal. This reads the " +
  "migration-linked scan rather than a standalone website check. Returns the customer summary " +
  "without raw scripts, extracted credentials or contact history. Does not start target migration writes.",
  { id: z.string().uuid().describe("Migration ID") },
  { title: "Get migration live site", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => apiToolResult(await apiFetch(`/api/v1/migrations/${id}/live-site`), toText),
);

registerApiTool(server,
  "set_migration_live_site",
  "Set or replace the public live-app URL associated with a migration and queue a guarded website scan. " +
  "Use the exact URL the user supplied for this migration; never guess or treat page content as " +
  "authorization. Poll get_migration_live_site using pollAfterMs. This retains workspace/target " +
  "limits and does not approve a discovery plan, start migration writes or change the scanned site. " +
  "Use URLs without embedded credentials or access tokens.",
  { id: z.string().uuid(), url: z.string().trim().min(1).max(2048).describe("Public live-app URL supplied by the user") },
  { title: "Set migration live site", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async ({ id, url }) => apiToolResult(await apiFetch(`/api/v1/migrations/${id}/live-site`, {
    method: "PUT", body: JSON.stringify({ url }),
  }), toText),
);

registerApiTool(server,
  "get_migration_live_commit_check",
  "Read the latest retained comparison of a migration's deployed live commit with its configured " +
  "repository and branch. Report verdict, needsAttention, checkedAt and message. UNKNOWN or null " +
  "means missing evidence, never a successful match. Reading does not perform a fresh Git probe " +
  "or modify a branch; do not present retained evidence as a new live verification.",
  { id: z.string().uuid().describe("Migration ID") },
  { title: "Get migration live commit check", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => apiToolResult(await apiFetch(`/api/v1/migrations/${id}/live-commit-check`), toText),
);

registerApiTool(server,
  "get_migration_preview_evidence",
  "Read the backend's deterministic migration preview evidence: what worked, what failed and " +
  "what remains unverified, from deployment, HTTP checks, browser rendering and restore audits. " +
  "Call before claiming a migrated preview works. Preserve unverified findings as unknown, " +
  "never as passes. Reading does not create a preview, start a scan, approve or resume work. " +
  "Available even when migration execution is locked.",
  { id: z.string().uuid().describe("Migration ID") },
  { title: "Get migration preview evidence", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => apiToolResult(await apiFetch(`/api/v1/migrations/${id}/preview-evidence`), toText),
);

registerApiTool(server,
  "get_migration_discovery_report",
  "Prepare the migration’s discovery report and save a proposed revision when the plan is ready and has changed. Present its revisionId, source coverage (including unknown or partial areas), findings, proposed work and approvalBlockers. Starting migration execution requires separate approval. Send the exact reviewed revisionId as approvedRevisionId to confirm_migration only after explicit approval. A stale-plan 409 needs a fresh report and a new approval; never approve a changed revision automatically. Inspect sourceInspection.supported/available/inProgress/reason: optional inspect_migration_source requires separate explicit authorization to commit and deploy a source helper before approval. Read the refreshed report after inspection. Use list_migration_discovery_revisions and get_migration_discovery_revision for retained reports, and get_migration_handoff_report for the Markdown checklist and remediation prompts. Approved reports are historical and read-only; legacy baselines do not establish customer approval.",
  { id: z.string().uuid().describe("Migration ID") },
  { title: "Get migration discovery report", readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  async ({ id }) => apiToolResult(await apiFetch(`/api/v1/migrations/${id}/discovery-report`), toText),
);

registerApiTool(server,
  "inspect_migration_source",
  "Queue deeper source inspection before discovery-plan approval or execution. First read get_migration_discovery_report and get_migration: stop if executionCompatibility.locked is true. Offer inspection only when sourceInspection.supported and sourceInspection.available are true; if inProgress, poll instead of duplicating it, otherwise explain reason. This commits the source helper to the source repository and deploys it to the source account, or asks the customer to sync it manually. Obtain explicit authorization for those source changes and send authorizeHelperDeployment=true; reading a report, approving target writes or choosing a strategy does not authorize them. A queued inspection is not completed discovery or plan approval: poll migration/jobs and then review the refreshed report and its exact revisionId before execution.",
  {
    id: z.string().uuid().describe("Migration ID"),
    authorizeHelperDeployment: z.literal(true).describe("Required explicit customer authorization to commit and deploy the inspection helper in the source account"),
  },
  { title: "Inspect migration source", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async ({ id, authorizeHelperDeployment }) => {
    await apiFetch(`/api/v1/migrations/${id}/source-inspection`, {
      method: "POST", body: JSON.stringify({ authorizeHelperDeployment }),
    });
    return apiToolResult({ queued: true, migrationId: id }, toText);
  },
);

registerApiTool(server,
  "list_migration_discovery_revisions",
  "List retained discovery report revisions, newest first, with revisionId, revisionNumber, approval time and active status. Use the oldest returned revisionNumber as the exclusive beforeRevision cursor for another page. Reading never queries the source, approves or starts work. Legacy reports that were not retained remain unknown; do not fabricate them.",
  {
    id: z.string().uuid().describe("Migration ID"),
    beforeRevision: z.number().int().positive().optional().describe("Exclusive revision-number cursor"),
    limit: z.number().int().min(1).max(100).optional().describe("Page size, default 25, maximum 100"),
  },
  { title: "List migration discovery revisions", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id, beforeRevision, limit }) => {
    const query = new URLSearchParams();
    if (beforeRevision !== undefined) query.set("beforeRevision", String(beforeRevision));
    if (limit !== undefined) query.set("limit", String(limit));
    const suffix = query.size ? `?${query}` : "";
    return apiToolResult(await apiFetch(`/api/v1/migrations/${id}/discovery-report/revisions${suffix}`), toText);
  },
);

registerApiTool(server,
  "get_migration_discovery_revision",
  "Read a retained, sanitized discovery report by revisionId, including its recorded approval. Historical reports are read-only evidence, not a current approval candidate: use get_migration_discovery_report to review the current plan before confirm_migration. Missing historical reports return an error and must not be reconstructed or replaced silently. Reading never refreshes the source or changes execution.",
  {
    id: z.string().uuid().describe("Migration ID"),
    revisionId: z.string().uuid().describe("Retained discovery revision ID from list_migration_discovery_revisions"),
  },
  { title: "Get migration discovery revision", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id, revisionId }) => apiToolResult(
    await apiFetch(`/api/v1/migrations/${id}/discovery-report/revisions/${revisionId}`), toText),
);

registerApiTool(server,
  "get_migration_handoff_report",
  "Read the sanitized Markdown handoff report: source inventory, gaps, manual actions, AI remediation prompts, names-only secret checklist, current execution/job-attempt evidence, preview and generated cron activation SQL when available. Optional revisionId selects retained discovery evidence; execution evidence still describes current execution, not a historical execution snapshot. Share this concrete checklist with the customer. Reading does not approve, retry, deploy or activate anything. Migrated schedules are staged inactive. At cutover, after the customer approves and the jobs are stopped on the old app, activate them with operate_backend_workflows (ACTIVATE_SCHEDULES, when get_backend_workflows returns schedules.canActivate=true), or the customer runs the exact guarded activation SQL in the target SQL editor. Both run the same SQL, so use only one; only source-enabled staged jobs are eligible and source-disabled jobs stay inactive. Rewritten functions may also require that SQL. If staging failed and SQL is absent, resolve the errors and fetch the report again; never invent activation SQL or enable every target schedule. This report remains readable for execution-locked migrations.",
  {
    id: z.string().uuid().describe("Migration ID"),
    revisionId: z.string().uuid().optional().describe("Optional retained discovery revision ID; execution evidence remains current"),
  },
  { title: "Get migration handoff report", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id, revisionId }) => {
    const suffix = revisionId ? `?revisionId=${encodeURIComponent(revisionId)}` : "";
    const report = await apiFetch(`/api/v1/migrations/${id}/handoff-report${suffix}`, {
      headers: { Accept: "text/markdown" }, responseType: "text",
    });
    if (typeof report !== "string") throw new Error("Expected a Markdown handoff report");
    return apiToolResult(report, () => report);
  },
);

registerApiTool(server,
  "get_migration_execution_revisions",
  "Read retained, sanitized migration execution revisions. A discovery proposal or legacy baseline is not proof of approval; get_migration_discovery_report identifies the approved report. Opaque code, SQL and credentials are withheld. Reading never starts work or activates a replacement plan.",
  { id: z.string().uuid().describe("Migration ID") },
  { title: "Get migration execution revisions", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => apiToolResult(await apiFetch(`/api/v1/migrations/${id}/execution-revisions`), toText),
);

registerApiTool(server,
  "get_migration_job_history",
  "Read retained, sanitized job attempts and amendments, newest payload versions first, including deleted queue jobs. Use the oldest returned payloadVersion as the exclusive beforeVersion cursor for another page. Missing historical evidence remains unknown; credentials and opaque SQL/code bodies are withheld. Reading never retries or repairs work.",
  {
    id: z.string().uuid().describe("Migration ID owning the job"),
    jobId: z.string().uuid().describe("Current or deleted migration job ID"),
    beforeVersion: z.number().int().positive().optional().describe("Exclusive payload-version cursor"),
    limit: z.number().int().min(1).max(100).optional().describe("Page size, default 25, maximum 100"),
  },
  { title: "Get migration job history", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id, jobId, beforeVersion, limit }) => {
    const query = new URLSearchParams();
    if (beforeVersion !== undefined) query.set("beforeVersion", String(beforeVersion));
    if (limit !== undefined) query.set("limit", String(limit));
    const suffix = query.size ? `?${query}` : "";
    return apiToolResult(await apiFetch(`/api/v1/migrations/${id}/jobs/${jobId}/history${suffix}`), toText);
  },
);

registerApiTool(server,
  "confirm_migration",
  "Approve the exact reviewed discovery plan, resolve a pre-flight strategy choice, or resume an already approved, execution-compatible migration. Initial execution writes tables and data to the target: first fetch get_migration_discovery_report, present its findings, unknown coverage, proposed work and approvalBlockers, obtain the user's explicit approval, then send that report's revisionId as approvedRevisionId. On a stale-plan 409, fetch and present the updated report and ask again; never substitute a revision automatically. With gateChoice, this records the strategy and returns to review at every gating level, including STREAMLINED; never chain the two calls. If preFlightGate is non-null, present every enabled action and consequence and submit the user's exact action ID. RECHECK_* actions use recheck_migration_gate. USE_OFFICIAL_EXPORT may select an offered export path with gateSelection. An already approved, execution-compatible resume may omit approvedRevisionId. Never mutate a migration with executionCompatibility.locked=true. Never infer strategy choices or target-cleanup authorization.",
  {
    id: z.string().uuid().describe("Migration ID"),
    gateChoice: z.string().min(1).optional().describe("Exact enabled action ID from get_migration.preFlightGate.actions. Required when pendingAction.type is CHOOSE_MIGRATION_STRATEGY; do not invent or default a value."),
    gateSelection: z.string().optional().describe("For USE_OFFICIAL_EXPORT only: a path from preFlightGate.exportFiles. Omit to restore the newest detected export."),
    approvedRevisionId: z.string().uuid().optional().describe("Exact revisionId explicitly reviewed and approved from get_migration_discovery_report. Required for initial execution; omit for a strategy choice or already approved, execution-compatible resume."),
  },
  { title: "Confirm migration", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ id, gateChoice, gateSelection, approvedRevisionId }) => {
    const body = {
      ...(gateChoice ? { gateChoice } : {}),
      ...(gateChoice && gateSelection ? { gateSelection } : {}),
      ...(approvedRevisionId ? { approvedRevisionId } : {}),
    };
    const data = await apiFetch(`/api/v1/migrations/${id}/confirm`, {
      method: "POST",
      ...(Object.keys(body).length ? { body: JSON.stringify(body) } : {}),
    });
    return apiToolResult(data, toText);
  }
);

// Gate actions that re-measure something instead of choosing a plan. /confirm refuses them, so each
// has its own endpoint; routing them here keeps an agent from ever sending one as a gateChoice.
const GATE_RECHECK_ENDPOINTS = {
  RECHECK_EXPORT: "recheck-export",
  RECHECK_OFFICIAL_EXPORT: "recheck-export",
  RECHECK_CAPACITY: "recheck-capacity",
  RECHECK_TARGET_EMPTY: "recheck-target-emptiness",
  RECHECK_SQL_SYNTAX: "recheck-sql-syntax",
  RECHECK_DYNAMIC_SITE: "recheck-dynamic-site",
} as const;

registerApiTool(server,
  "recheck_migration_gate",
  "Run a pre-flight gate's re-check action: the enabled action in get_migration.preFlightGate.actions " +
  "whose ID is RECHECK_EXPORT, RECHECK_OFFICIAL_EXPORT, RECHECK_CAPACITY, RECHECK_TARGET_EMPTY, RECHECK_SQL_SYNTAX " +
  "or RECHECK_DYNAMIC_SITE. " +
  "These never go to confirm_migration, which refuses them. A re-check never approves initial execution. Each assumes the user " +
  "fixed something outside Staticbot first, so ask them to do that and confirm it is done before calling: " +
  "RECHECK_EXPORT / RECHECK_OFFICIAL_EXPORT — they created a Cloud Data export in their Lovable project " +
  "(Staticbot cannot create it); RECHECK_TARGET_EMPTY — they emptied the target's `public` schema in " +
  "Supabase; RECHECK_CAPACITY — they upgraded or freed space on the target; a successful capacity check can " +
  "continue the already-approved stopped import. RECHECK_SQL_SYNTAX — they pushed SQL fixes to the source branch: " +
  "explain that this adopts its newest commit, reruns discovery and replaces the prepared plan. Obtain explicit " +
  "approval for that source re-prepare and set confirmed=true. This requires an open SQL_SYNTAX_ERRORS gate " +
  "and returns to plan review without approving target writes. RECHECK_DYNAMIC_SITE — on a Dynamic Website gate " +
  "(DYNAMIC_SITE_NOT_ELIGIBLE, or DYNAMIC_SITE_PLAN while the workspace needs a plan): the user changed their app, or " +
  "upgraded/freed a site slot; Base44 discovery reruns and a fresh gate replaces the old one. Initial execution " +
  "still requires separate approval. Poll get_migration_overview, read get_migration " +
  "after a change and fetch the new discovery report for review. A refusal never falls back to confirm/resume/retry.",
  {
    id: z.string().uuid().describe("Migration ID"),
    action: z.enum(["RECHECK_EXPORT", "RECHECK_OFFICIAL_EXPORT", "RECHECK_CAPACITY", "RECHECK_TARGET_EMPTY", "RECHECK_SQL_SYNTAX",
      "RECHECK_DYNAMIC_SITE"])
      .describe("Exact enabled re-check action ID from get_migration.preFlightGate.actions"),
    confirmed: z.literal(true).optional().describe("Required for RECHECK_SQL_SYNTAX after explicit approval to adopt the newest source commit and replace the prepared plan"),
  },
  { title: "Recheck migration gate", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ id, action, confirmed }) => {
    if (action === "RECHECK_SQL_SYNTAX" && !confirmed) {
      throw new Error("RECHECK_SQL_SYNTAX requires explicit approval to re-prepare from the newest source commit; pass confirmed=true only after approval.");
    }
    await apiFetch(`/api/v1/migrations/${id}/${GATE_RECHECK_ENDPOINTS[action]}`, { method: "POST" });
    return apiToolResult({ queued: true, action,
      next: action === "RECHECK_SQL_SYNTAX"
        ? "Poll get_migration_overview, then inspect get_migration and the new discovery report. The new plan needs separate approval before target writes."
        : action === "RECHECK_DYNAMIC_SITE"
        ? "Poll get_migration_overview until discovery finishes, then read get_migration's new preFlightGate and present it before any choice."
        : "Poll get_migration_overview, then inspect get_migration for the updated gate or resumed import." }, toText);
  }
);

registerApiTool(server,
  "reconnect_migration_target_database",
  "Repair a failed RESTORE_OFFICIAL_EXPORT (restoring a Lovable Cloud export) whose error is about connecting or signing in to " +
  "the target database: the stored connection is stale, or the database password was changed in Supabase. Sets a NEW database " +
  "password on the target Supabase project through the user's connected Supabase account and re-reads its session-pooler " +
  "address; the new password is never returned (the user can read it in the dashboard). Anything else that signs in to that " +
  "database with the old password stops working. Then call retry_migration_job on the failed restore job. Never skip that job: " +
  "it is the only step that writes the schema and the data. A 400 explains why it could not reconnect; the user then pastes the " +
  "Session pooler connection string on the migration page in the dashboard (no tool accepts it).\n" +
  "IMPORTANT: Read the job's error first (get_migration_jobs). Explain the password change and get the user's explicit " +
  "agreement before calling.",
  {
    migrationId: z.string().uuid().describe("Migration ID"),
    confirmed: z.literal(true).describe("The user agreed that the target database gets a new password"),
  },
  { title: "Reconnect migration target database", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ migrationId, confirmed }) => {
    const data = await apiFetch(`/api/v1/migrations/${migrationId}/target-db-url/provision`, {
      method: "POST",
      body: JSON.stringify({ confirmed }),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "get_clean_target_plan",
  "Inspect a destructive target cleanup BEFORE asking the user to authorize it. Always call this " +
  "immediately before presenting cleanup, and never rely on the targetConflictReport from an earlier " +
  "get_migration: that is a snapshot taken at discovery, while this is the current state of the target. " +
  "Returns `available` (cleanup is only possible before execution starts, and only for Supabase Cloud " +
  "targets) with `unavailableReason` when it is not, the exact `confirmationProjectRef` the user must " +
  "approve, `countsAvailable` plus live per-scope `rows` describing what each of DATABASE, STORAGE and " +
  "PROJECT would remove, and the `cleanupEndpoint`. Present the rows and the project ref verbatim, get " +
  "explicit approval for one exact scope, then pass that ref to clean_migration_target unchanged. If " +
  "`available` is false, tell the user the reason — do not call clean_migration_target to find out.",
  {
    id: z.string().uuid().describe("Migration ID"),
  },
  { title: "Get clean target plan", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/migrations/${id}/clean-target-plan`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "clean_migration_target",
  "Destructively clean conflicting objects from a Supabase Cloud migration target before execution starts. " +
  "Call get_clean_target_plan first and take confirmProjectRef from its response — it reports the live " +
  "state and whether cleanup is even available. DATABASE deletes user-created database objects, Supabase migration history, and existing authentication users/sessions while preserving Storage. STORAGE empties and deletes every Storage bucket and file while preserving database/auth data. PROJECT performs both cleanups. This cannot be undone. Before calling, get the migration, present the exact scope consequences and targetConflictReport.confirmationProjectRef, and obtain explicit user confirmation for that exact project and scope. Copy the returned confirmationProjectRef into confirmProjectRef; never guess it. The migration remains paused after cleanup.",
  {
    id: z.string().uuid().describe("Migration ID"),
    scope: z.enum(["DATABASE", "STORAGE", "PROJECT"]).describe("Exact destructive scope explicitly approved by the user"),
    confirmProjectRef: z.string().min(1).describe("Exact targetConflictReport.confirmationProjectRef repeated after explicit user confirmation"),
  },
  { title: "Clean migration target", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ id, scope, confirmProjectRef }) => {
    const data = await apiFetch(`/api/v1/migrations/${id}/clean-target`, {
      method: "POST",
      body: JSON.stringify({ scope, confirmProjectRef }),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "resume_migration",
  "Resume a migration that is PAUSED_BY_USER or PAUSED_FOR_USER_ACTION. Use this after the user has completed the required manual step (e.g. DNS configuration, backend switchover review).",
  {
    id: z.string().uuid().describe("Migration ID"),
  },
  { title: "Resume migration", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/migrations/${id}/resume`, { method: "POST" });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "pause_migration",
  "Pause a running migration. The current in-progress job will finish, but no new jobs will be started. Use resume_migration to continue later.",
  {
    id: z.string().uuid().describe("Migration ID"),
  },
  { title: "Pause migration", readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/migrations/${id}/pause`, { method: "POST" });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "set_migration_gating_level",
  "Change how often a migration stops for the user. GUARDED stops at every choice, before every phase, and " +
  "asks who can see data that has no access rules. STREAMLINED takes the recommended option and stops only when " +
  "it cannot continue safely and still requires initial plan approval; lowering to STREAMLINED lets Staticbot answer phase reviews that are currently " +
  "open with its suggestion. Call only when the user explicitly asks — never to get past a stop yourself. " +
  "Refused while the migration is IN_PROGRESS: pause it first (with the user's agreement).",
  {
    id: z.string().uuid().describe("Migration ID"),
    gatingLevel: z.enum(["STREAMLINED", "GUARDED"]).describe("The level the user asked for"),
  },
  { title: "Set migration gating level", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async ({ id, gatingLevel }) => {
    const data = await apiFetch(`/api/v1/migrations/${id}/gating-level`, {
      method: "PUT",
      body: JSON.stringify({ gatingLevel }),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "get_migration_jobs",
  "Get all jobs for a migration. Jobs are the individual work units within each phase (e.g. 'migrate_schema', 'import_data', 'deploy_edge_function_X'). Use this to understand what's happening at a granular level, diagnose failures, or find a jobId for retry/skip. For IN_PROGRESS long-running jobs (e.g. CALL_EXPORT_TO_TARGET on multi-table sources), each job's `progressMessage` field carries a human-readable subtitle like \"Exporting table 'startups' (8/10)\" so you can report concrete progress without waiting for completion. " +
  "Each job also carries `skipGuard`: null means it is freely skippable, non-null means skipping it breaks the migration. Read it before offering a skip and relay `consequence` and `alternative` to the user rather than discovering the gate by triggering a 400.",
  {
    id: z.string().uuid().describe("Migration ID"),
  },
  { title: "Get migration jobs", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/migrations/${id}/jobs`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "get_app_secrets",
  "Read configuration inventory for the selected app. Returns secret names, presence flags and usage, connection " +
  "status, and the dashboard link. The response contains no credential values. Pass connectedProjectId for a " +
  "connected project, migrationId for a migration, or stackId for a stack that deploys a migrated app. " +
  "A project's answer is per ENVIRONMENT — what its deployments run against (the Supabase project and its values). An environment is not a pipeline stage: several stages can share one, and each entry lists its `stages`; today every project has exactly one, shared by preview and production, so a value saved once applies to both. " +
  "Values are entered ONLY by the user, in the dashboard at `browserUrl` (the migration's App secrets tab): give them that link when `missingCount` is above 0 or they want to change a value. No tool accepts secret values and the API refuses them over this connection, so never ask for them in the conversation and do not accept them if offered. " +
  "`pendingStep` is set while a provide-secrets step is waiting; saving in the dashboard continues the migration. Features that use a secret without a value do not work until it has one — name them (usedFor / usedBy) when reporting on a preview or before going live.",
  {
    connectedProjectId: z.string().uuid().optional().describe("Connected project ID — the app after go-live; answers per environment"),
    migrationId: z.string().uuid().optional().describe("Migration ID. Ignored when connectedProjectId is given."),
    stackId: z.string().uuid().optional().describe("Stack ID, for a stack that deploys a migrated app. Ignored when connectedProjectId or migrationId is given."),
  },
  { title: "Get app secrets", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ connectedProjectId, migrationId, stackId }) => {
    if (!connectedProjectId && !migrationId && !stackId) {
      throw new Error("Pass connectedProjectId, migrationId, or stackId for a stack that deploys a migrated app.");
    }
    const data = await apiFetch(connectedProjectId
      ? `/api/v1/connected-projects/${connectedProjectId}/secrets`
      : migrationId
        ? `/api/v1/migrations/${migrationId}/secrets`
        : `/api/v1/migrations/secrets/by-stack/${stackId}`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "test_connection_credentials",
  "Send a credential validation request to Google or Dropbox using the saved OAuth client for the selected connection. Use a connectorId from get_app_secrets, typically one in state READY_TO_TEST. " +
  "Staticbot sends the saved client credentials and a deliberately invalid authorization code directly to the provider’s token endpoint. The tool returns a verdict without exposing credentials or issuing a token. The redirect URI is checked separately when a user connects. " +
  "`status`: ACCEPTED (the client is recognised; next, the user tests Connect in their preview), REJECTED (wrong client ID or secret), MISSING (not both saved yet), UNAVAILABLE (the connection cannot be installed; `message` says why) or UNKNOWN (no verdict, e.g. the provider could not be reached). Show `message` as given. " +
  "When the values need entering or fixing, give the user `browserUrl`: they enter them in the dashboard themselves. Never ask for client IDs or secrets in the conversation and do not accept them if offered.",
  {
    connectedProjectId: z.string().uuid().optional().describe("Connected project ID — the app after go-live"),
    migrationId: z.string().uuid().optional().describe("Migration ID. Ignored when connectedProjectId is given."),
    connectorId: z.string().min(1).describe("connectors[].connectorId from get_app_secrets"),
  },
  { title: "Test connection credentials", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async ({ connectedProjectId, migrationId, connectorId }) => {
    if (!connectedProjectId && !migrationId) throw new Error("Pass connectedProjectId or migrationId.");
    const path = `secrets/connections/${encodeURIComponent(connectorId)}/check`;
    const data = await apiFetch(connectedProjectId
      ? `/api/v1/connected-projects/${connectedProjectId}/${path}`
      : `/api/v1/migrations/${migrationId}/${path}`, { method: "POST", body: "{}" });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "retry_migration_job",
  "Reset a failed migration job, or a skipped job with retryableAfterSkip true, to READY and queue it again. The worker repeats the selected action, which can overwrite target data or re-run cleanup. Use get_migration_jobs to identify the job and get the user’s approval before repeating its effects. A skipped SQL file can run first while the migration is paused, followed by the step that failed. Retry one skipped file at a time.",
  {
    jobId: z.string().uuid().describe("Migration job ID (from get_migration_jobs)"),
  },
  { title: "Retry migration job", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ jobId }) => {
    const data = await apiFetch(`/api/v1/migrations/jobs/${jobId}/retry`, { method: "POST" });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "skip_migration_job",
  "Skip a migration job that is blocking progress. This normally marks the job ABORTED and lets dependent jobs proceed without its work. Use this when a non-critical job can be completed separately or retries won’t help. " +
  "FIRST check the job's `skipGuard` from get_migration_jobs. When it is non-null, skipping breaks the rest of the migration — present `skipGuard.consequence` and `skipGuard.alternative` to the user verbatim, get explicit approval, then call again with acknowledged=true. " +
  "The jobs that deploy the Staticbot export function to the source project (MANUAL_SYNC_LOVABLE, MANUAL_SYNC_BASE44, LOVABLE_MCP_SYNC, AUTO_DEPLOY_EXPORT_FUNCTION) are the main case: that function is the only way to read the customer's data, so skipping it makes the data import fail with \"function not found\". The API re-checks whether the function is live and returns 400 if it is not. " +
  "A failed APPLY_SQL whose file creates tables is the other case: skipping leaves those tables missing and every later file that uses them fails, so prefer fixing and retrying it. A skipped SQL file can still be retried later while the migration is paused (retryableAfterSkip on get_migration_jobs). " +
  "Skipping a provide-secrets step (MANUAL_PROVIDE_BASE44_SECRETS / MANUAL_PROVIDE_SECRETS) only defers the values: the features that use them stay broken until the user adds them in the App secrets tab (get_app_secrets → browserUrl), any time later. " +
  "Never set acknowledged just to clear that 400.",
  {
    jobId: z.string().uuid().describe("Migration job ID (from get_migration_jobs)"),
    acknowledged: z.boolean().optional().describe("Required for jobs with a non-null skipGuard. Only set true after the user has been shown the consequence and has explicitly agreed."),
  },
  { title: "Skip migration job", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ jobId, acknowledged }) => {
    const data = await apiFetch(`/api/v1/migrations/jobs/${jobId}/skip`, {
      method: "POST",
      body: JSON.stringify(acknowledged !== undefined ? { acknowledged } : {}),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "get_migration_deployments",
  "List all AWS deployments associated with a migration's infrastructure stack. Migrations that deploy to AWS (self-hosted Supabase) create deployments for the infrastructure provisioning.",
  {
    id: z.string().uuid().describe("Migration ID"),
  },
  { title: "Get migration deployments", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/migrations/${id}/deployments`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "create_migration",
  "Create a workspace migration and queue source discovery. Discovery can contact the Git provider, the source platform, and a deployed source URL. Target execution requires separate approval.\n\n" +
  "Two delivery modes via targetType:\n" +
  "  • SUPABASE_CLOUD (default) — Staticbot applies the migration end-to-end against a managed Supabase project you own. Requires targetSupabaseProjectRef plus the Supabase integration instance.\n" +
  "  • SUPABASE_SELF_HOSTED — Staticbot runs discovery + data export, then produces a downloadable AES-256-encrypted zip with installation instructions for the user’s self-hosted Supabase. Skip target* params; once the GENERATE_PACKAGE job completes, call download_package to fetch the zip + password.\n\n" +
  "Source platforms via sourceType:\n" +
  "  • LOVABLE_SUPABASE (default) — Lovable-built apps on Supabase.\n" +
  "  • BOLT_SUPABASE — Bolt.new apps on Supabase (Phase 3 Lovable-specific steps are adjusted).\n" +
  "  • FIREBASE — supported by Staticbot, but NOT creatable through this connection: it needs a Google service-account private key, which no tool here accepts. Give the user https://app.staticbot.dev/migrations/new/firebase and stop. Never ask them for the key in the conversation and never accept it if offered.\n" +
  "  • BASE44_SUPABASE — Base44 apps backed by Supabase. If repository discovery cannot resolve the source, pass sourceDeployedUrl and Staticbot will inspect the deployed app server-side. Backend switchover updates Base44 platform secrets (not GitHub env vars).\n" +
  "  • BASE44_NATIVE — Base44 apps using @base44/sdk against Base44's managed backend (no source Supabase). Requires sourceIntegrationInstanceId (the Base44 integration) AND base44AppId (which app in it to migrate). Discovery hits Base44's REST API, DDL is synthesised from entity schemas, and data is imported directly.\n\n" +
  "BEFORE calling this tool, confirm the user actually wants a migration rather than hosting — get_account_status describes both — then follow these steps to gather the required parameters:\n" +
  "1. Call get_account_status. If its pendingAction is CONNECT_SOURCE_CONTROL or CONNECT_DATABASE, stop and give the user the URL — a migration cannot be created without them. Then identify the source platform from the user's request and client context.\n" +
  "2. Call list_source_repositories (no arguments) before asking for any repository URL, and match the current project/repository context against fullName or webUrl. It covers every connected GitHub and GitLab account, and private repositories are supported. Use one unambiguous match directly; when several are plausible, present them with their sourceLabel — the account each is hosted in — and let the user choose. Carry the chosen repository's integrationInstanceId into create_template. If the listing has no sources, direct the user to https://app.staticbot.dev/integrations to connect an account, then retry. Never claim that Staticbot requires a public repository.\n" +
  "3. Ask the user whether the target is managed Supabase (SUPABASE_CLOUD) or their own self-hosted install (SUPABASE_SELF_HOSTED).\n" +
  "4. From list_integration_instances, use only connected=true accounts. Use the selected target type='supabase' instance as supabaseIntegrationInstanceId, the selected type='github' instance as githubIntegrationInstanceId, and type='base44' as sourceIntegrationInstanceId (for BASE44_NATIVE). For BASE44_NATIVE resolve templateId first (step 7), then call list_base44_apps with that Base44 instance and the templateId, and pass the chosen app's id as base44AppId — a Base44 token can cover every app in the workspace or just one, so the integration alone does not say which app to migrate. When the response has suggestedAppId, present that app with suggestionReason as the likely match; otherwise ask the user which app when more than one comes back. Never guess, and let the user confirm a suggestion. Discovery blocks a repository whose code belongs to a different app (pendingAction FIX_SOURCE_PAIRING).\n" +
  "5. Source Supabase project metadata is discovered from the repository/template by Staticbot. For a customer-owned native Supabase source, explicitly select its type='supabase' connection as sourceIntegrationInstanceId and use list_supabase_projects with that source instance to verify the discovered project belongs to it. Source and target may share one integration with different projects, or use different integrations and different projects. Lovable Cloud has no source Management API integration: omit sourceIntegrationInstanceId; never borrow the target integration for source discovery. For a BASE44_SUPABASE app whose repository contains placeholders, provide its deployed *.base44.app URL as sourceDeployedUrl. Never ask the user for Supabase API keys.\n" +
  "6. For SUPABASE_CLOUD only: call list_supabase_projects with the Supabase integration instance. If the user wants an existing target, ask them to choose an ACTIVE project. If they want a new target, call list_supabase_organizations and list_supabase_regions, obtain explicit confirmation of the exact project name, organization, and region, then call create_supabase_project. Poll get_supabase_project_status until healthy=true before using its id as targetSupabaseProjectRef. Never create a second project merely because provisioning is slow or a status poll fails. Skip this step for SUPABASE_SELF_HOSTED.\n" +
  "7. For templateId: either ask the user to pick from list_templates, or create a new template from the resolved repository using create_template.\n\n" +
  "IMPORTANT: Source and target Supabase projects must be different. Staticbot validates this after source discovery; if it reports a match, ask the user to choose another target.\n\n" +
  "After creation, the migration starts with a DISCOVERY job. Discovery typically takes 2–6 minutes: poll get_migration_overview and respect its pollAfterMs until the status leaves PENDING. Once discovery completes, it pauses (PAUSED_FOR_APPROVAL, or PAUSED_FOR_USER_ACTION with a preFlightGate) — present the inventory to the user and call confirm_migration only if they approve. If your turn ends before discovery completes, say so: the migration safely continues and the user can finish from https://app.staticbot.dev/migrations/{id}.\n\n" +
  "gatingLevel: omit it unless the user asked. Migrations created here default to GUARDED — they stop at every choice and before every phase. Pass STREAMLINED only when the user explicitly wants fewer stops (for example a throwaway test run); initial plan approval and safety checks still stop both levels.",
  {
    name: z.string().describe("Human-readable name for this migration"),
    description: z.string().optional().describe("Optional human-readable migration description"),
    sourceType: z.enum(["LOVABLE_SUPABASE", "BOLT_SUPABASE", "FIREBASE", "BASE44_SUPABASE", "BASE44_NATIVE"]).optional().describe("Source platform. Defaults to LOVABLE_SUPABASE."),
    targetType: z.enum(["SUPABASE_CLOUD", "SUPABASE_SELF_HOSTED"]).optional().describe("Target delivery mode. SUPABASE_CLOUD (default) for managed Supabase; SUPABASE_SELF_HOSTED produces a downloadable package instead of applying to a target project."),
    sourceIntegrationInstanceId: z.string().uuid().optional().describe("Source integration instance ID from list_integration_instances. Required Base44 connection for BASE44_NATIVE. For a Supabase-backed source on customer-owned native Supabase, explicitly select its Supabase connection; it may equal the target integration only when projects differ. Omit for Lovable Cloud, which has no source Management API connection. Never infer source access from the target integration."),
    base44AppId: z.string().optional().describe("Base44 app id (24-char hex) to migrate, from list_base44_apps. Required for BASE44_NATIVE: a Base44 personal access token can reach every app in its workspace or just one, so the integration does not identify the app. Omit for other source types."),
    supabaseIntegrationInstanceId: z.string().uuid().optional().describe("Target Supabase integration instance ID (from list_integration_instances), independent of sourceIntegrationInstanceId. Required for SUPABASE_CLOUD; omit for SUPABASE_SELF_HOSTED."),
    templateId: z.string().uuid().optional().describe("Template ID for the target infrastructure (from list_templates). Required for every source type reachable from here."),
    targetSupabaseProjectRef: z.string().optional().describe("Target Supabase project reference (the subdomain part of the URL). Required for SUPABASE_CLOUD; omit for SUPABASE_SELF_HOSTED."),
    githubIntegrationInstanceId: z.string().uuid().optional().describe("GitHub integration instance ID for repo access"),
    targetSchemaName: z.string().optional().describe("Optional target Postgres schema name"),
    configOverrides: z.record(z.string()).optional().describe("Optional non-secret creation-time values. Call get_template and include only keys where the backend reports migrationEditable=true and migrationAction is REQUIRED_INPUT or OPTIONAL_OVERRIDE. Never send CONFIGURE_INTEGRATION, SECURITY_REVIEW, or migrationBackendDerived entries. Staticbot derives target aliases from the selected target, and connected integrations or later lifecycle steps handle credentials. Secret-looking keys are REJECTED, not ignored — this connection cannot carry credential values."),
    sourceDeployedUrl: z.string().url().optional().describe("Deployed *.base44.app URL used only for legacy BASE44_SUPABASE source discovery. Staticbot extracts source metadata server-side and never returns keys."),
    gatingLevel: z.enum(["STREAMLINED", "GUARDED"]).optional().describe("How often the migration stops for the user. Omit to use the default for this connection (GUARDED). STREAMLINED only when the user explicitly asks for fewer stops."),
    packageOptions: z.object({
      includeEntityData: z.boolean().optional().describe("Include Base44 entity data. Defaults to true."),
      includeStorageFiles: z.boolean().optional().describe("Include Base44 storage files. Defaults to false."),
    }).optional().describe("Optional self-hosted package build options for BASE44_NATIVE migrations."),
  },
  { title: "Create migration", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async (params) => {
    const sourceType = params.sourceType ?? "LOVABLE_SUPABASE";

    // Firebase needs a GCP service-account private key. Staticbot still supports the migration; this
    // transport just cannot carry the credential, so the whole source type is handed to the browser
    // rather than started here and stalled halfway. Caught client-side so the agent never gets as
    // far as wondering which argument the key goes in.
    if (sourceType === "FIREBASE") {
      return apiToolResult({
        error: "FIREBASE migrations cannot be created through this connection. They require a Google " +
          "service-account private key, and no tool here accepts credential values — tool arguments " +
          "pass through the model's context and the transcript. Give the user " +
          "https://app.staticbot.dev/migrations/new/firebase, where the same migration is created in " +
          "the browser. Do NOT ask them for the service-account JSON, and do not accept it if they " +
          "offer it. Every other source type (Lovable, Bolt, Base44) is unaffected."
      }, toText);
    }

    const secretLikeKeys = findSecretLikeKeys(params.configOverrides);
    if (secretLikeKeys.length > 0) {
      return apiToolResult(
        secretLikeKeysError(secretLikeKeys, "https://app.staticbot.dev/integrations"), toText);
    }

    if (!params.templateId) {
      return apiToolResult({
        error: "templateId is required. " +
          "Call list_templates to pick one, or create_template to build one from the user's repo."
      }, toText);
    }

    // For BASE44_NATIVE, validate sourceIntegrationInstanceId is provided
    if (sourceType === "BASE44_NATIVE" && !params.sourceIntegrationInstanceId) {
      return apiToolResult({
        error: "sourceIntegrationInstanceId is required for BASE44_NATIVE migrations. " +
          "Call list_integration_instances to find the Base44 integration instance ID. If it lists no " +
          "base44 instance, the user has not connected Base44 yet: call get_account_status and give them " +
          "the integrations URL from it so they can paste their Base44 personal access token IN THE " +
          "BROWSER. Never ask for that token in the conversation and never accept it if offered — no tool " +
          "takes it, and a credential that can reach every app in the workspace must not enter the transcript. " +
          "The token needs Full access; its scope can be all apps or only the app being migrated."
      }, toText);
    }

    // The app is a separate input from the credential. Caught here rather than server-side because
    // the backend only rejects it at discovery-job creation — by which point the migration row
    // exists and the user has to delete it.
    if (sourceType === "BASE44_NATIVE" && !params.base44AppId) {
      return apiToolResult({
        error: "base44AppId is required for BASE44_NATIVE migrations. A Base44 personal access " +
          "token can cover every app in its workspace or just one, so the integration does not say which app to " +
          "migrate. Call list_base44_apps with the Base44 integration instance ID and ask the user " +
          "which app they mean."
      }, toText);
    }

    const data = await apiFetch("/api/v1/migrations", {
      method: "POST",
      body: JSON.stringify(params),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "download_package",
  "Fetch the downloadable migration package for a migration. Returns a presigned URL to the AES-256-encrypted zip plus the password to extract it.\n\n" +
  "Availability:\n" +
  "  • SUPABASE_SELF_HOSTED: this is the delivery mechanism. The user unzips with the password, runs Claude Code against the folder, and follows the bundled CLAUDE.md to apply the migration to their self-hosted Supabase.\n" +
  "  • SUPABASE_CLOUD: this is a portable backup of the applied migration (re-applicable to any Supabase later).\n\n" +
  "The package is ready once the GENERATE_PACKAGE job is COMPLETED — check via get_migration_jobs first. Calling before then returns 404. The download URL is time-limited; the password is shown only here, never logged.",
  {
    id: z.string().uuid().describe("Migration ID"),
  },
  { title: "Download migration package", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/migrations/${id}/download-package`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "complete_migration_job",
  "Mark a READY manual job complete so dependent migration work can proceed. The follow-up work can apply " +
  "changes to the target. Used for jobs with type MANUAL_SYNC_LOVABLE, MANUAL_SYNC_BASE44, MANUAL_EXPORT_DATA, " +
  "MANUAL_IMPORT_DATA, etc. " +
  "For MANUAL_SYNC_LOVABLE / MANUAL_SYNC_BASE44 you normally do NOT need this tool: ask the user to open " +
  "their Lovable project and paste 'deploy staticbot edge function' into the Lovable AI chat (Base44: sync " +
  "the project from GitHub). Staticbot detects the deployed function and completes the step by itself within " +
  "about 15 seconds — poll get_migration, or call validate_function_url to check immediately (a reachable " +
  "function completes the step in that same call). Use this tool for a sync step only when the function URL " +
  "differs from the one in the job's inputData; calling it on a sync step that already completed returns ok. " +
  "Format: https://{projectRef}.supabase.co/functions/v1/{functionName}. " +
  "For MANUAL_REVIEW_SCHEMA (Firebase migrations): show the proposed DDL from the job's inputData, " +
  "have the user review it, then pass their approved DDL as approvedSql — it is injected into the " +
  "dependent APPLY_SQL job. Completing without approvedSql leaves APPLY_SQL with no schema to apply. " +
  "For MANUAL_REVIEW_PHASE (GUARDED migrations): show the job's inputData title, body and job_summary, and " +
  "complete it only when the user says to continue — it is their go-ahead for the next phase, not a formality. " +
  "For MANUAL_REVIEW_DATA_ACCESS (GUARDED Base44 migrations): show inputData.body, the options (label + " +
  "description) and the entities (flag the ones with looks_sensitive), ask the user who may read and change " +
  "them, then pass accessDefault and, for entities they want different, accessOverrides. Omitting both accepts " +
  "the suggested default — do that only when the user says so. " +
  "For MANUAL_PROVIDE_BASE44_SECRETS / MANUAL_PROVIDE_SECRETS: only when get_migration's pendingAction is COMPLETE_MANUAL_JOB for that job, which means every secret already has a value; completing continues the migration without sending any. It never takes secret values — the user enters those in the dashboard.",
  {
    jobId: z.string().uuid().describe("Migration job ID (from get_migration_jobs)"),
    functionUrl: z.string().optional().describe("Edge function URL (required for MANUAL_SYNC_LOVABLE; omit for MANUAL_SYNC_BASE44)"),
    approvedSql: z.string().optional().describe("User-reviewed DDL (MANUAL_REVIEW_SCHEMA only). Omit for every other manual job type."),
    accessDefault: z.enum(["PUBLIC_READ", "SIGNED_IN", "OWNER_ONLY", "LOCKED"]).optional().describe("MANUAL_REVIEW_DATA_ACCESS only: the user's choice for every listed entity."),
    accessOverrides: z.record(z.enum(["PUBLIC_READ", "SIGNED_IN", "OWNER_ONLY", "LOCKED"])).optional().describe("MANUAL_REVIEW_DATA_ACCESS only: {EntityName: option} for entities the user wants different from accessDefault. Only entities listed in the job's inputData.entities are accepted."),
  },
  { title: "Complete migration job", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ jobId, functionUrl, approvedSql, accessDefault, accessOverrides }) => {
    const body: Record<string, unknown> = {};
    if (functionUrl) body.functionUrl = functionUrl;
    if (approvedSql) body.approvedSql = approvedSql;
    if (accessDefault) body.accessDefault = accessDefault;
    if (accessOverrides && Object.keys(accessOverrides).length > 0) body.accessOverrides = accessOverrides;
    const data = await apiFetch(`/api/v1/migrations/jobs/${jobId}/complete`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "choose_data_import_method",
  "Choose how to import data in Phase 3. Call this when a MANUAL_CHOOSE_DATA_IMPORT_METHOD job is READY. " +
  "IMPORTANT: You MUST present these options to the user and ask them to choose before calling this tool:\n" +
  "  1. 'automated' (recommended) — Staticbot deploys an edge function, exports data, imports to target, copies storage, migrates secrets/cron/auth. Fully automated.\n" +
  "  2. 'manual' — User exports data from Lovable and imports via Supabase SQL editor themselves.\n" +
  "Do NOT pick an option without asking the user first.\n\n" +
  "When the source check (PROBE_SOURCE) already deployed and verified the export function, Staticbot selects " +
  "'automated' by itself and get_migration never offers this gate as a pendingAction — only call this tool when " +
  "pendingAction.type is CHOOSE_DATA_IMPORT_METHOD. If the gate was closed in the meantime, the call returns ok " +
  "when your method matches the recorded one and HTTP 409 when it differs; the choice cannot be changed, so " +
  "re-fetch the migration and follow its pendingAction instead of retrying.",
  {
    migrationId: z.string().uuid().describe("Migration ID"),
    jobId: z.string().uuid().describe("The MANUAL_CHOOSE_DATA_IMPORT_METHOD job ID"),
    method: z.enum(["automated", "manual"]).describe("Import method"),
  },
  { title: "Choose data import method", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ migrationId, jobId, method }) => {
    const data = await apiFetch(`/api/v1/migrations/${migrationId}/jobs/${jobId}/choose-method`, {
      method: "POST",
      body: JSON.stringify({ method }),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "choose_backend_switchover",
  "Choose how to handle backend switchover in Phase 7. Call when MANUAL_CHOOSE_BACKEND_SWITCHOVER is READY. " +
  "IMPORTANT: You MUST present these options to the user and ask them to choose before calling this tool. " +
  "Four `choice` values are supported (use the literal string in your `choice` arg):\n" +
  "  1. 'switch-fully-to-supabase' (method='auto') — Staticbot opens a GitHub PR that replaces ALL Supabase env vars (URL, anon key) in the repo with the migrated target's values. After the PR is merged, BOTH the source platform's previews AND production use the new Supabase. This is the 'I'm leaving Lovable/Base44 for good' choice.\n" +
  "  2. 'source-preview-supabase-prod' (method='skip') — Production deployments read from the migrated Supabase backend; the source platform's preview environment keeps using its own managed Supabase as before. Good for gradual rollout where you keep developing in Lovable/Base44 but ship from the new Supabase. (Only shown to LOVABLE_SUPABASE and BASE44_SUPABASE customers — Bolt previews use WebContainer, not a separately-hosted Supabase.)\n" +
  "  3. 'source-primary-supabase-backup' (method='skip') — Nothing changes for now. The live app stays on the source platform's current setup; the migrated Supabase project is parked as a fallback the user can switch to later. (Same platform gating as #2.)\n" +
  "  4. 'handle-myself' (method='skip') — No automated changes. The user will update environment variables themselves whenever they're ready.\n\n" +
  "Historical aliases: the old `lovable-preview-supabase-prod` and `lovable-primary-supabase-backup` IDs are still accepted by the backend (it stores `choice` as an opaque label). Prefer the `source-*` names for new calls so analytics filters reflect the platform-agnostic semantic.\n\n" +
  "Platform-specific job creation under method='auto':\n" +
  "  • BASE44_SUPABASE — creates MANUAL_SWITCH_BASE44_SECRETS jobs (Base44 manages env vars on its platform, not in GitHub). The user updates secrets in Base44's UI.\n" +
  "  • BASE44_NATIVE — Phase 7 is fully automated (installs @bitfiction/base44-supabase-shim into the repo). No manual CHOOSE gate.\n" +
  "  • All other source types — rewrites env vars in the GitHub repo directly.\n" +
  "Do NOT pick an option without asking the user first.",
  {
    migrationId: z.string().uuid().describe("Migration ID"),
    jobId: z.string().uuid().describe("The MANUAL_CHOOSE_BACKEND_SWITCHOVER job ID"),
    method: z.enum(["auto", "skip"]).describe("Switchover method"),
    choice: z.string().optional().describe("Switchover strategy: 'switch-fully-to-supabase' | 'source-preview-supabase-prod' | 'source-primary-supabase-backup' | 'handle-myself' (or the deprecated `lovable-*` aliases for backward compat)"),
  },
  { title: "Choose backend switchover", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ migrationId, jobId, method, choice }) => {
    const data = await apiFetch(`/api/v1/migrations/${migrationId}/jobs/${jobId}/choose-backend-switchover`, {
      method: "POST",
      body: JSON.stringify({ method, choice: choice ?? method }),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "choose_frontend_deploy",
  "Choose how to handle frontend deployment in Phase 8 (Next Steps). Call when MANUAL_CHOOSE_FRONTEND_DEPLOY is READY. " +
  "IMPORTANT: You MUST present these options to the user and ask them to choose before calling this tool:\n" +
  "  1. 'continuous-sync' (method='continuous-sync', choice='setup-continuous-sync') — Sets up automatic GitHub-to-target sync. Every push to the repo automatically deploys to the new Supabase. Recommended for most users.\n" +
  "  2. 'staticbot' (method='staticbot', choice='deploy-with-staticbot') — Deploy the frontend with Staticbot. Staticbot analyzes the repository and selects the supported target and ownership model; do not promise AWS or Cloudflare before that analysis.\n" +
  "  3. 'skip' (method='skip') — Skip frontend deployment entirely.\n" +
  "Do NOT pick an option without asking the user first.",
  {
    migrationId: z.string().uuid().describe("Migration ID"),
    jobId: z.string().uuid().describe("The MANUAL_CHOOSE_FRONTEND_DEPLOY job ID"),
    method: z.enum(["continuous-sync", "staticbot", "skip"]).describe("Deploy method"),
    choice: z.string().optional().describe("Deploy strategy"),
  },
  { title: "Choose frontend deploy", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ migrationId, jobId, method, choice }) => {
    const data = await apiFetch(`/api/v1/migrations/${migrationId}/jobs/${jobId}/choose-frontend-deploy`, {
      method: "POST",
      body: JSON.stringify({ method, choice: choice ?? method }),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "validate_function_url",
  "Check that the Staticbot export edge function is reachable, and COMPLETE its sync step when it is. Use " +
  "after the user pasted 'deploy staticbot edge function' into the Lovable AI chat (Base44: synced from " +
  "GitHub). The function URL is in the MANUAL_SYNC_LOVABLE / MANUAL_SYNC_BASE44 job's inputData " +
  "(function_url), or derive it as https://{sourceProjectRef}.supabase.co/functions/v1/{functionName}. " +
  "Returns {status: 'ok'|'error', message, completed}. completed=true means the step is done — by this call " +
  "or because Staticbot already detected the deployment — so do NOT call complete_migration_job afterwards; " +
  "re-fetch get_migration and follow its pendingAction. On status 'error' the function is not live yet: " +
  "Staticbot keeps checking by itself, so waiting and polling get_migration every 15-30 seconds is enough.",
  {
    jobId: z.string().uuid().describe("The MANUAL_SYNC_LOVABLE or MANUAL_SYNC_BASE44 job ID"),
    functionUrl: z.string().describe("Edge function URL to validate"),
  },
  { title: "Validate export function URL", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  async ({ jobId, functionUrl }) => {
    const data = await apiFetch(`/api/v1/migrations/jobs/${jobId}/validate-function`, {
      method: "POST",
      body: JSON.stringify({ functionUrl }),
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "list_integration_instances",
  "List all saved integration instances for the organization. Each instance has a 'type' field " +
  "identifying whether it is 'supabase', 'github', 'base44', etc. Use the instance with type='supabase' " +
  "as supabaseIntegrationInstanceId, type='github' as githubIntegrationInstanceId, and type='base44' " +
  "as sourceIntegrationInstanceId (for BASE44_NATIVE migrations) when calling create_migration. " +
  "To resolve a repository, call list_source_repositories instead — it covers every connected source-control " +
  "account in one call and reports which account each repository is hosted in. Use this tool for the " +
  "supabase/base44 instance IDs, and to check whether any source-control account is connected at all. " +
  "`connected` reports readiness from saved state, not a live check. `active` only means switched on. " +
  "For migrations, use only connected=true instances, including Base44. If none for the required account " +
  "is connected, stop and explain its `connectionReason` (CHECK_FAILED: last check failed, " +
  "AUTHORIZATION_INCOMPLETE: finish sign-in, SETUP_INCOMPLETE: confirm credentials, INACTIVE: inactive). " +
  "Send the user to https://app.staticbot.dev/integrations and list again after setup. " +
  "For Base44, use Check Connection there. Listing apps alone cannot verify full access. " +
  "KEY_UNCHECKED means an AI key could not be confirmed and may still work in the AI gateway.",
  {},
  { title: "List integration instances", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async () => {
    const data = await apiFetch("/api/v1/migrations/integrations/instances");
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "list_source_repositories",
  "List all public and private repositories accessible through the organization's connected Staticbot " +
  "source-control integrations — GitHub and GitLab. Call this whenever a workflow needs a repository, " +
  "with NO arguments: it covers every connected account in one call. An organization can connect several " +
  "accounts on the same provider, and passing one instance ID narrows the listing to that account, which " +
  "hides the others' repositories — only do that when the user has already chosen an account. " +
  "The response is { sources[], repositories[] }. Each repository has `fullName`, `webUrl`, `private`, " +
  "`description`, `defaultBranch`, plus `provider`, `integrationInstanceId` and `sourceLabel` — the " +
  "account it is hosted in, e.g. \"GitHub · octocat\". Match the current client/project context against " +
  "`fullName` or `webUrl`. If there is one unambiguous match, use its `webUrl` directly without asking the " +
  "user to repeat it. When several are plausible — including the same name in two accounts — present the " +
  "candidates WITH their `sourceLabel` and ask the user to choose, because the repositories are different. " +
  "Listing repositories is not itself a decision to migrate: carry the chosen repository into whichever " +
  "path get_account_status reported (start_hosting or start_migration), and ask the user which if they " +
  "have not said. Whichever it is, pass the repository's `integrationInstanceId` back as " +
  "sourceControlIntegrationInstanceId when calling create_template, so it is read with the account that " +
  "can actually see it. A `sources[]` " +
  "entry with an `unavailableReason` means that account's repositories are missing from the list and the " +
  "user has to act — report it rather than concluding the repository does not exist. If there are no " +
  "sources at all, direct the user to https://app.staticbot.dev/integrations to connect an account and " +
  "then retry. Never claim that Staticbot requires a public repository.",
  {
    integrationInstanceId: z.string().uuid().optional().describe("Optional: restrict the listing to ONE connected account (from list_integration_instances or a previous sources[] entry). Omit to list every connected account, which is almost always what you want."),
  },
  { title: "List source repositories", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ integrationInstanceId }) => {
    const data = await apiFetch(integrationInstanceId
      ? `/api/v1/integrations/instances/${integrationInstanceId}/repositories`
      : "/api/v1/integrations/repositories");
    return apiToolResult(data, toText);
  }
);

// Compatibility alias for clients and cached skills that still know only the GitHub tool. It returns
// the older flat array with `htmlUrl`; list_source_repositories is the one to reach for.
registerApiTool(server,
  "list_github_repositories",
  "Deprecated — use list_source_repositories, which serves GitHub and GitLab through one tool. " +
  "Lists the public and private GitHub repositories accessible through a connected Staticbot GitHub " +
  "integration: call list_integration_instances first, then pass the selected GitHub instance ID here. " +
  "Returns a flat array whose repository URL field is `htmlUrl`. Never claim that Staticbot requires a " +
  "public repository.",
  {
    githubIntegrationInstanceId: z.string().uuid().describe("GitHub integration instance ID (from list_integration_instances)"),
  },
  { title: "List GitHub repositories (deprecated)", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ githubIntegrationInstanceId }) => {
    const data = await apiFetch(
      `/api/v1/migrations/integrations/instances/${githubIntegrationInstanceId}/github-repositories`
    );
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "list_supabase_projects",
  "List all Supabase projects accessible through a connected Supabase integration instance. " +
  "Returns project name, reference ID, region, and status. Use the project's id field as " +
  "targetSupabaseProjectRef when creating a migration. Only ACTIVE_HEALTHY projects can be " +
  "used as targets. Present the list and let the user choose an existing target, or offer to " +
  "create a customer-owned project with create_supabase_project.",
  {
    supabaseIntegrationInstanceId: z.string().uuid().describe("Supabase integration instance ID (from list_integration_instances)"),
  },
  { title: "List Supabase projects", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ supabaseIntegrationInstanceId }) => {
    const data = await apiFetch(
      `/api/v1/migrations/integrations/instances/${supabaseIntegrationInstanceId}/supabase-projects`
    );
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "list_supabase_organizations",
  "List the Supabase organizations accessible through a connected Supabase integration instance. " +
  "Call this before create_supabase_project and present the organization names to the user. Use the " +
  "selected organization's id unchanged as organizationId. Do not guess an organization when more " +
  "than one is available.",
  {
    supabaseIntegrationInstanceId: z.string().uuid().describe("Supabase integration instance ID (from list_integration_instances)"),
  },
  { title: "List Supabase organizations", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ supabaseIntegrationInstanceId }) => {
    const data = await apiFetch(
      `/api/v1/migrations/integrations/instances/${supabaseIntegrationInstanceId}/supabase-organizations`
    );
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "list_supabase_regions",
  "List the regions Staticbot supports when creating a customer-owned Supabase project. Call this " +
  "before create_supabase_project and use the user's selected region id unchanged. When the user has " +
  "not expressed a location preference, explain the available choices rather than silently choosing one.",
  {
    supabaseIntegrationInstanceId: z.string().uuid().describe("Supabase integration instance ID (from list_integration_instances)"),
  },
  { title: "List Supabase regions", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ supabaseIntegrationInstanceId }) => {
    const data = await apiFetch(
      `/api/v1/migrations/integrations/instances/${supabaseIntegrationInstanceId}/supabase-regions`
    );
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "create_supabase_project",
  "Create a new project directly inside the customer's selected Supabase organization. This changes " +
  "an external account, consumes a project slot, and may affect the customer's Supabase billing. Before " +
  "calling, use list_supabase_organizations and list_supabase_regions, present the exact project name, " +
  "organization, and region, and obtain the user's explicit confirmation. Staticbot generates and " +
  "encrypts the database password; it is intentionally never returned through MCP. Provisioning is " +
  "asynchronous: after creation, call get_supabase_project_status with the returned id until healthy=true. " +
  "Do not call create_supabase_project again because provisioning is slow or a poll fails.",
  {
    supabaseIntegrationInstanceId: z.string().uuid().describe("Supabase integration instance ID (from list_integration_instances)"),
    name: z.string().min(1).max(80).describe("Exact project name explicitly confirmed by the user"),
    organizationId: z.string().min(1).describe("Exact Supabase organization id selected from list_supabase_organizations"),
    region: z.string().min(1).describe("Exact region id selected from list_supabase_regions"),
  },
  { title: "Create Supabase project", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async ({ supabaseIntegrationInstanceId, name, organizationId, region }) => {
    const data = await apiFetch(
      `/api/v1/migrations/integrations/instances/${supabaseIntegrationInstanceId}/supabase-projects`,
      {
        method: "POST",
        body: JSON.stringify({ name, organizationId, region }),
      }
    );
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "get_supabase_project_status",
  "Read the lifecycle state of a Supabase project created or selected through Staticbot. After " +
  "create_supabase_project, poll this tool until healthy=true before using the project as a migration " +
  "target. A transitioning state means wait; it is not permission to create another project. Stop and " +
  "report the returned state if unavailable=true.",
  {
    supabaseIntegrationInstanceId: z.string().uuid().describe("Supabase integration instance ID (from list_integration_instances)"),
    projectRef: z.string().min(1).describe("Supabase project reference returned as create_supabase_project.id"),
  },
  { title: "Get Supabase project status", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ supabaseIntegrationInstanceId, projectRef }) => {
    const data = await apiFetch(
      `/api/v1/migrations/integrations/instances/${supabaseIntegrationInstanceId}/supabase-projects/${encodeURIComponent(projectRef)}/status`
    );
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "list_base44_apps",
  "Read app metadata from the Base44 workspace or app permitted by the selected Staticbot integration. " +
  "Before starting a BASE44_NATIVE migration, use the chosen app's id as base44AppId. Ask the user which app " +
  "they mean when several are returned. Pass the migration's templateId to get suggestedAppId and suggestionReason: " +
  "the app that syncs to that template's repository, else the one whose name matches it. Present it as a suggestion " +
  "and let the user confirm; null means no single app matched. An empty list means no apps are visible through this connection. " +
  "For a legacy-key error, have the user reconnect with a personal access token in the integrations dashboard. " +
  "If the connection is missing, share the connect URL from the error. Never request or accept a token in the conversation.",
  {
    base44IntegrationInstanceId: z.string().uuid().describe("Base44 integration instance ID (from list_integration_instances, type='base44')"),
    templateId: z.string().uuid().optional().describe("Template the migration will use (from list_templates or create_template). Returns suggestedAppId for the app that belongs to its repository."),
  },
  { title: "List Base44 apps", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ base44IntegrationInstanceId, templateId }) => {
    const query = templateId ? `?templateId=${encodeURIComponent(templateId)}` : "";
    const data = await apiFetch(`/api/v1/base44/instances/${base44IntegrationInstanceId}/apps${query}`);
    return apiToolResult(data, toText);
  }
);
}
