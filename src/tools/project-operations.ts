import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ToolContext } from "../context.js";
import { apiToolResult, registerApiTool } from "../server/api-tool.js";

export function registerProjectOperationTools(server: McpServer, { apiFetch, toText }: ToolContext): void {

  registerApiTool(server,
    "get_connected_project_preview_verification",
    "Read production-preview checks for the exact deployed build and saved settings. This local read does not probe or enqueue. " +
      "Inspect current/state/scope and each check: build completion and anonymous page rendering do not prove sign-in, " +
      "social login, server functions, workflow execution, data permissions or the deployed shim revision. " +
      "STALE or REBUILD_REQUIRED means earlier results do not verify the current preview. " +
      "Current failures also appear in list_pending_actions. Use recheck_connected_project_preview for a fresh passive check.",
    { id: z.string().uuid() },
    { title: "Get connected project preview verification", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ id }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/preview-verification`), toText),
  );
  registerApiTool(server,
    "recheck_connected_project_preview",
    "Queue anonymous read-only browser checks for the production preview. First read get_connected_project_preview_verification " +
      "and copy its deploymentId, buildKey and settingsKey exactly. Changed targets return 409; refresh instead of substituting targets. " +
      "Does not deploy, submit forms, sign users in or deliberately invoke workflows. A queued response is not a passed check; " +
      "poll get_connected_project_preview_verification. Requires project development permission.",
    { id: z.string().uuid(), expectedDeploymentId: z.string().uuid(),
      expectedBuildKey: z.string().regex(/^[a-f0-9]{64}$/), expectedSettingsKey: z.string().regex(/^[a-f0-9]{64}$/) },
    { title: "Recheck connected project preview", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    async ({ id, expectedDeploymentId, expectedBuildKey, expectedSettingsKey }) => apiToolResult(
      await apiFetch(`/api/v1/connected-projects/${id}/preview-verification`, {
        method: "POST", body: JSON.stringify({ expectedDeploymentId, expectedBuildKey, expectedSettingsKey }),
      }), toText),
  );

  registerApiTool(server,
    "get_connected_project_operations",
    "Inspect a connected project's current builder/live branch targets, effective permissions, " +
      "and repository webhook scope, including other projects/templates sharing that webhook. " +
      "Read this before proposing a preview build, live-branch switch, sync-to-live or webhook change. " +
      "Permission flags are role permissions; feature flags and current workflow state can still block an action. " +
      "Reading does not fetch Git or change a repository, webhook or deployment. Contains no webhook secret.",
    { id: z.string().uuid().describe("Connected project ID") },
    { title: "Get connected project operations", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ id }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/operations`), toText),
  );

  registerApiTool(server,
    "get_connected_project_audit",
    "Read a connected project's audit trail, newest first (latest 100): live-branch switches with who made them, " +
      "when, and from/to branch (oldStatus/newStatus), migration backend link changes, and Sync to Live runs. " +
      "Use it to answer \"when and how did this project start deploying branch X?\". Read-only.",
    { id: z.string().uuid().describe("Connected project ID") },
    { title: "Get connected project audit", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ id }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/audit`), toText),
  );

  registerApiTool(server,
    "get_connected_project_connectors",
    "Read which external services a connected project's app depends on (for example Google or Dropbox connections), " +
      "grouped by backend environment with the pipeline stages, including Live, that run on it. Check discoveryState " +
      "first: only SUPPORTED with zero connections means the app uses none. INCOMPLETE lists what is known but may miss " +
      "some; UNSUPPORTED_SOURCE, UNRESOLVED_APPLICATION, NOT_MIGRATED and NOT_AVAILABLE mean the inventory could not be " +
      "read, so never report them as no dependencies. Each connection has a setup state (READY_TO_TEST, " +
      "NEEDS_CREDENTIALS, NOT_INSTALLED, NEEDS_REVIEW, UNKNOWN) and a reason. READY_TO_TEST is not a verified " +
      "sign-in. accountMode, clientOwnership, custody and confidence are separate facts; report UNKNOWN as unknown " +
      "instead of inferring it. possiblyRemoved means the latest scan no longer finds it. Returns credential names, " +
      "never values or user grants. Read-only: it does not contact the provider or set anything up. Use " +
      "test_connection_credentials to check saved credentials.",
    { id: z.string().uuid().describe("Connected project ID") },
    { title: "Get connected project connectors", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ id }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/connectors`), toText),
  );

  registerApiTool(server,
    "build_connected_project_preview",
    "Build or refresh the project's live-tracking branch preview. Inspect get_connected_project_operations " +
      "and obtain explicit approval first: this can provision preview infrastructure and replace an " +
      "existing preview. A queued response is not success; monitor list_connected_project_previews " +
      "and get_deployment. This does not itself approve or promote production.",
    { id: z.string().uuid(), confirmed: z.literal(true).describe("True only after explicit approval of this preview build") },
    { title: "Build connected project preview", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    async ({ id, confirmed }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/build-preview`, {
      method: "POST", body: JSON.stringify({ confirmed }),
    }), toText),
  );

  registerApiTool(server,
    "switch_connected_project_migration_backend",
    "Explicitly switch this app's project to a completed migration's backend, including its sync credentials. " +
      "Inspect the project and migration first and obtain approval naming the target backend. " +
      "The previous migration must be archived and no sync may be active. " +
      "The live build stays as it is until a new preview is verified and promoted.",
    {
      id: z.string().uuid().describe("Connected project ID"),
      migrationId: z.string().uuid().describe("Completed migration of this project's app"),
      confirmed: z.literal(true).describe("True only after approval of the named backend switch"),
    },
    { title: "Switch connected project migration backend", readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    async ({ id, migrationId }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/migration-backend`, {
      method: "POST", body: JSON.stringify({ migrationId }),
    }), toText),
  );

  const branchInput = {
    id: z.string().uuid().describe("Connected project ID"),
    confirmed: z.literal(true).describe("True only after explicit approval of the named branch targets and consequences"),
    expectedLiveBranch: z.string().min(1).describe("Exact liveBranch just inspected via get_connected_project_operations"),
    expectedBuilderBranch: z.string().min(1).describe("Exact builderBranch just inspected via get_connected_project_operations"),
  };
  const liveBranchInput = {
    ...branchInput,
    repositoryTakeoverAcknowledged: z.literal(true).describe(
      "True only after the user explicitly confirms that this repository is completely disconnected from " +
      "the AI builder (Lovable, Base44, Bolt, …) and the migrated changes are merged into the builder branch. " +
      "Staticbot cannot verify this; a merged pull request or an unchanged branch is not proof."),
  };
  registerApiTool(server,
    "switch_connected_project_live_branch",
    "Switch live deployment to the project's existing builder branch (cut the cord). This stops " +
      "maintaining the Staticbot mirror and can redeploy the production site. It is optional: launching " +
      "and continuing development on the mirror branch is the recommended path. It is not an arbitrary " +
      "branch picker; switch_connected_project_back_to_mirror is the way back. Staticbot refuses the switch when it reads the builder " +
      "branch and finds it lacks the migrated backend (for Base44, no @staticbot/base44-supabase-shim in package.json); " +
      "relay that refusal instead of retrying. Every switch is recorded in get_connected_project_audit. " +
      "Inspect get_connected_project_operations, " +
      "explain the exact current and target branches and obtain explicit approval before confirmed=true. " +
      "Before repositoryTakeoverAcknowledged=true, warn that a still-connected AI builder can push to the " +
      "builder branch and overwrite Staticbot's migration changes, breaking the hosted app, and get the " +
      "user's own confirmation that the repository is disconnected and the migrated changes are merged; " +
      "never infer it. Forward both branch names verbatim. On a 409 inspect again and obtain fresh " +
      "approval; never substitute new targets automatically. A branch switch can succeed while " +
      "redeployment fails: report the returned message and redeployed flag accurately.",
    liveBranchInput,
    { title: "Switch connected project live branch", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    async ({ id, ...body }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/live-branch`, {
      method: "POST", body: JSON.stringify(body),
    }), toText),
  );
  registerApiTool(server,
    "switch_connected_project_back_to_mirror",
    "Switch live deployment back from the builder branch to Staticbot's mirror branch (staticbot/live): the reverse " +
      "of switch_connected_project_live_branch. Continuous sync again merges each builder push into the mirror, which " +
      "can use AI credits when a push conflicts with the migrated changes. If the mirror already contains the builder " +
      "branch and the app is live, the mirror's proven preview is promoted to production; otherwise a catch-up sync " +
      "starts and production keeps serving the builder branch until the updated preview is promoted. Refused when " +
      "the mirror branch is missing or lacks the migrated backend; relay that refusal. Inspect " +
      "get_connected_project_operations (liveBranch must equal builderBranch), explain the consequences and obtain " +
      "explicit approval before confirmed=true. Forward both branch names verbatim; on a 409 inspect again. Report " +
      "the returned message and redeployed flag accurately. Recorded in get_connected_project_audit.",
    branchInput,
    { title: "Switch connected project back to mirror", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    async ({ id, ...body }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/live-branch/mirror`, {
      method: "POST", body: JSON.stringify(body),
    }), toText),
  );
  registerApiTool(server,
    "sync_connected_project_to_live",
    "Check and merge the migration preview branch onto the project's live mirror branch, creating " +
      "the mirror if missing. This can write Git commits and trigger builds. Inspect project operations " +
      "and branch previews first; explain the preview-to-live merge and obtain explicit approval. " +
      "Forward the inspected live and builder branch names; a 409 requires fresh inspection and approval. " +
      "The backend refuses merging into the builder branch and retains its feature/eligibility guards. " +
      "A 202 may return an already-running runId: monitor get_sync_run/get_sync_run_jobs rather than " +
      "queueing another action or claiming the merge or deployment finished.",
    branchInput,
    { title: "Sync connected project to live", readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    async ({ id, ...body }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/sync-to-live`, {
      method: "POST", body: JSON.stringify(body),
    }), toText),
  );

  for (const [name, title, endpoint, consequence, destructive] of [
    ["setup_connected_project_webhook", "Set up connected project webhook", "setup-webhook", "Register the repository's GitHub webhook so pushes can trigger sync and preview builds.", false],
    ["reset_connected_project_webhook", "Reset connected project webhook", "reset-webhook", "Replace the repository's GitHub webhook and rotate its internal secret; this affects push-triggered automation.", true],
    ["disable_connected_project_webhook", "Disable connected project webhook", "disable-webhook", "Clear the repository's webhook configuration and request upstream deletion; pushes stop triggering its Staticbot automation.", true],
  ] as const) {
    registerApiTool(server, name,
      consequence + " First inspect get_connected_project_operations and show every affected project " +
      "and the template count sharing the repository webhook. Obtain explicit approval for that scope " +
      "before confirmed=true. Copy webhook.repositoryConfigId to expectedRepositoryConfigId; do not " +
      "invent it. On changed-target 409 inspect and ask again. This supports GitHub only, and agency " +
      "client projects must use the source project's webhook. Secrets remain server-side. Reset and " +
      "disable use best-effort upstream deletion: remoteDeletionVerified=false is not proof that " +
      "GitHub removed the previous hook. Preserve that limitation and the returned message.",
      { id: z.string().uuid(), confirmed: z.literal(true).describe("Explicit approval of the inspected shared webhook scope"),
        expectedRepositoryConfigId: z.string().uuid().describe("Exact webhook.repositoryConfigId returned by project operations") },
      { title, readOnlyHint: false, destructiveHint: destructive, openWorldHint: true },
      async ({ id, ...body }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/${endpoint}`, {
        method: "POST", body: JSON.stringify(body),
      }), toText),
    );
  }
}
