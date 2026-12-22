import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { ToolContext } from "../context.js";
import { apiToolResult, registerApiTool } from "../server/api-tool.js";

/**
 * Registered on every transport. Bodies are unchanged from the original single-file server; the only
 * difference is that apiFetch and toText now arrive per call rather than closing over module state,
 * which is what lets one registry serve both the API-key stdio server and the hosted OAuth one.
 */
export function registerTemplateTools(server: McpServer, { apiFetch, toText }: ToolContext): void {
// ─── Templates ───────────────────────────────────────────────────────────────

registerApiTool(server,
  "list_templates",
  "List templates owned by the current organization by default, including requests like 'show all my templates'. " +
  "Use scope ALL when the user explicitly asks for all available templates or asks to include built-in templates. " +
  "Use scope BUILT_IN when the user explicitly asks for the built-in catalog. When asked about a specific built-in template by name, use BUILT_IN to resolve its ID and show only that template's details. " +
  "Use get_template for full details, including configuration variables. For a specific template attached to a stack, get its templateId from get_stack. " +
  "For hosting or migration, reuse an exact repository match when one exists; otherwise create " +
  "a new template from the repository resolved through list_source_repositories. Ask the user to choose only when " +
  "multiple existing templates or repositories are plausible — and when two repositories share a name, show which " +
  "account each is hosted in (sourceLabel) so the choice is meaningful.",
  {
    scope: z.enum(["OWNED", "BUILT_IN", "ALL"]).optional().describe(
      "OWNED (default) lists customer-owned templates. BUILT_IN lists Staticbot's catalog. ALL lists both. Choose BUILT_IN or ALL only for an explicit request.",
    ),
  },
  { title: "List templates", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ scope = "OWNED" }) => {
    const data = await apiFetch(`/api/v1/templates?scope=${scope}`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "get_template",
  "Get details of an organization-owned or built-in template by ID, including its backend-classified configuration variables. Each entry has `key`, `configured` (whether a value is set at all), and sanitized `value`. Staticbot never returns credential values, so read `configured` to tell \"withheld\" apart from \"not set\". For migrations, follow `migrationAction`, `collectionStage`, `sensitivity`, `resolution`, `integration`, and `migrationHint`; do not infer meaning or safety from prefixes. Include a configOverride only when `migrationEditable=true`. `migrationBackendDerived=true` means Staticbot derives the value from target state and user input cannot take precedence. `SECURITY_REVIEW` means stop and explain the client-exposure finding; `REVIEW_CONFIGURATION` means the variable needs an explicit template annotation. Never request either as a configOverride. `CONFIGURE_INTEGRATION` is follow-up work, not a migration-creation input. `connectedProjectId` is the project this template's app belongs to (get_connected_project); null for built-in templates.",
  {
    id: z.string().uuid().describe("Template ID"),
  },
  { title: "Get template", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/templates/${id}`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "create_template",
  "Create a private Staticbot template by reading the specified GitHub or GitLab repository. The scan detects platforms, env vars, and builders. " +
  "Both public and private repositories are supported through the organization's connected Staticbot source-control integration. " +
  "Before asking the user for a URL, call list_source_repositories and use an unambiguous repository match from " +
  "the current client/project context, passing that repository's integrationInstanceId as " +
  "sourceControlIntegrationInstanceId — with several accounts connected, only that one's token can read the repo, " +
  "and omitting it makes a private repository look missing. If no source-control integration is connected, direct " +
  "the user to https://app.staticbot.dev/integrations and retry after they connect it. Never claim the repository must be public. " +
  "Staticbot also classifies the repository's hosting workload; inspect the returned `hostingWorkload` and `isSsr` fields instead of choosing AWS or Cloudflare from agent-side heuristics. " +
  "A template is the shared starting point for BOTH Staticbot paths — hosting the repository and migrating " +
  "the app off its builder — so creating one does not commit the user to a migration. Use it when no " +
  "existing template from list_templates matches the repo. " +
  "For an app in a subfolder, pass repoPath so the scan and deployment use that folder. Without it, if the root holds " +
  "no app and exactly one subfolder does, Staticbot selects that folder. Check the returned repoPath and tell the user " +
  "which folder was used. " +
  "When the user wants to host this app, set launch=true, the same as Launch my app in the dashboard: production starts " +
  "with manual sign-off, and for GitHub Staticbot registers a push webhook on the repository so the preview follows new " +
  "commits. Tell the user about the webhook first. Omit launch for a migration or when the purpose is not decided. " +
  "Launch setup is best-effort and never changes an existing pipeline, so afterwards read get_release_pipeline with the " +
  "returned connectedProjectId: if production is not MANUAL, say so and offer set_release_gate. webhookConfigured in " +
  "get_connected_project shows whether pushes are connected. " +
  "If scanIncomplete is true, show scanStatusMessage and resolve source access before deploying. " +
  "The response's connectedProjectId is the hosting-only project the import created for this app; use it with the connected-project tools. " +
  "The name is optional — if omitted, it's derived from the repo name.",
  {
    repoLink: z.string().describe("Repository URL (public or private; e.g. https://github.com/owner/repo or https://gitlab.com/group/project). Resolve it with list_source_repositories when a source-control integration is connected."),
    name: z.string().optional().describe("Template name (derived from repo name if omitted)"),
    repoPath: z.string().optional().describe("Folder within the repository to scan and deploy, such as repo or apps/web. Omit for the repository root; a single app in a subfolder is then detected automatically."),
    sourceControlIntegrationInstanceId: z.string().uuid().optional().describe("The repository's integrationInstanceId from list_source_repositories — the account it is hosted in. Pass it whenever the repo came from discovery: with several accounts connected on one provider, only that account's token can read it."),
    launch: z.boolean().optional().describe("True when importing an app to host: manual production sign-off and GitHub push previews. Defaults to false."),
  },
  { title: "Create template", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  async ({ repoLink, name, repoPath, sourceControlIntegrationInstanceId, launch }) => {
    const body: Record<string, string | boolean> = { repoLink };
    if (name) body.name = name;
    if (repoPath !== undefined) body.repoPath = repoPath;
    if (sourceControlIntegrationInstanceId) {
      body.sourceControlIntegrationInstanceId = sourceControlIntegrationInstanceId;
    }
    if (launch !== undefined) body.launch = launch;
    const data = await apiFetch("/api/v1/templates", {
      method: "POST",
      body: JSON.stringify(body),
    });
    return apiToolResult(data, toText);
  }
);

}
