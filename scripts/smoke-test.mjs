import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StdioClientTransport,
  getDefaultEnvironment,
} from "@modelcontextprotocol/sdk/client/stdio.js";

const expectedToolCount = 150;
const expectedTools = [
  "enable_continuous_sync",
  "get_deployment_runtime_logs",
  "reconnect_migration_target_database",
  "get_change_status",
  "report_app_bug",
  "get_bug_report",
  "get_bug_fix_preview",
  "prepare_bug_fix_preview",
  "record_bug_fix_check",
  "set_connected_project_sync_approvals",
  "get_connected_project_preview_verification",
  "recheck_connected_project_preview",
  "get_sync_merge_conflict",
  "resolve_sync_merge_with_ai",
  "recheck_sync_merge_conflict",
  "recheck_native_migration",
  "get_connected_project_launch",
  "launch_connected_project",
  "get_sign_in_page",
  "set_sign_in_page",
  "get_google_sign_in",
  "get_release_pipeline",
  "approve_release",
  "reject_release",
  "set_release_gate",
  "abort_deployment",
  "destroy_deployment",
  "get_connected_project_cutover",
  "check_connected_project_cutover",
  "copy_connected_project_late_changes",
  "mark_cutover_conflicts_reviewed",
  "get_data_comparison",
  "start_data_comparison",
  "get_account_status",
  "scan_website",
  "get_website_scan",
  "get_migration_live_site",
  "set_migration_live_site",
  "get_migration_live_commit_check",
  "get_migration_source_recovery",
  "restore_migration_source_snapshot",
  "get_backend_workflows",
  "operate_backend_workflows",
  "get_feature_branch_preview_settings",
  "set_feature_branch_preview_settings",
  "build_feature_branch_preview",
  "preview_migration_source_update",
  "update_migration_source",
  "get_external_auth_domain",
  "set_external_auth_domain",
  "get_connected_project_operations",
  "get_connected_project_audit",
  "get_connected_project_connectors",
  "build_connected_project_preview",
  "switch_connected_project_live_branch",
  "switch_connected_project_back_to_mirror",
  "sync_connected_project_to_live",
  "setup_connected_project_webhook",
  "reset_connected_project_webhook",
  "disable_connected_project_webhook",
  "list_templates",
  "get_deployment",
  "push_dns_to_cloudflare",
  "check_dns_records",
  "get_worker_app_dns",
  "list_domains",
  "get_domain",
  "list_aws_hosting_targets",
  "list_cloudflare_hosting_targets",
  "preflight_cloudflare_hosting",
  "recheck_dns_verification",
  "get_migration_overview",
  "get_migration",
  "get_migration_discovery_report",
  "get_migration_preview_evidence",
  "inspect_migration_source",
  "list_migration_discovery_revisions",
  "get_migration_discovery_revision",
  "get_migration_handoff_report",
  "get_migration_execution_revisions",
  "get_migration_job_history",
  "get_app_secrets",
  "test_connection_credentials",
  "list_source_repositories",
  "list_github_repositories",
  "list_supabase_organizations",
  "list_supabase_regions",
  "create_supabase_project",
  "get_supabase_project_status",
  "get_clean_target_plan",
  "clean_migration_target",
  "recheck_migration_gate",
  "create_migration_preview",
  "set_connected_project_sync_mode",
  "list_connected_project_previews",
  "list_pending_actions",
  "list_platform_updates",
  "check_platform_updates",
  "apply_platform_updates",
  "dismiss_platform_update",
  "refresh_platform_update",
  "restore_platform_update_functions",
];

const installedCommand = process.env.STATICBOT_MCP_COMMAND;

const ownedTemplate = {
  id: "00000000-0000-4000-8000-000000000061",
  name: "Tipsy Jar",
  templateCategory: "STATIC_WEBSITE",
};
const builtInTemplate = {
  id: "00000000-0000-4000-8000-000000000062",
  name: "S3 and CloudFront",
  templateCategory: "INFRA",
};
const builtInDetails = { ...builtInTemplate, configVariables: [] };
const templateResponses = new Map([
  ["/api/v1/templates", [ownedTemplate, builtInTemplate]],
  ["/api/v1/templates?scope=OWNED", [ownedTemplate]],
  ["/api/v1/templates?scope=BUILT_IN", [builtInTemplate]],
  ["/api/v1/templates?scope=ALL", [ownedTemplate, builtInTemplate]],
  [`/api/v1/templates/${builtInTemplate.id}`, builtInDetails],
]);

const apiRequests = [];
const apiServer = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  apiRequests.push({ method: request.method, url: request.url, body });
  if (request.url?.endsWith("/confirm") && body.includes("00000000-0000-4000-8000-000000000057")) {
    response.writeHead(409, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ message: "Discovery changed. Review the new revision before approving." }));
    return;
  }
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(JSON.stringify(templateResponses.get(request.url) ?? []));
});
await new Promise((resolve, reject) => {
  apiServer.once("error", reject);
  apiServer.listen(0, "127.0.0.1", resolve);
});
const address = apiServer.address();
assert(address && typeof address === "object", "mock API server must expose its port");

const transport = new StdioClientTransport({
  command: installedCommand ?? process.execPath,
  args: installedCommand ? [] : ["dist/index.js"],
  env: {
    ...getDefaultEnvironment(),
    STATICBOT_API_KEY: "smoke-test-only",
    STATICBOT_API_URL: `http://127.0.0.1:${address.port}`,
  },
  stderr: "pipe",
});

const client = new Client(
  { name: "staticbot-mcp-smoke-test", version: "1.0.0" },
  { capabilities: {} },
);

try {
  await client.connect(transport);
  const { tools } = await client.listTools();
  const names = tools.map(({ name }) => name);

  assert.equal(
    tools.length,
    expectedToolCount,
    `expected ${expectedToolCount} tools, received ${tools.length}`,
  );
  assert.equal(new Set(names).size, names.length, "tool names must be unique");

  for (const name of expectedTools) {
    assert(names.includes(name), `missing representative tool: ${name}`);
  }

  // Directory reviews read these straight from tools/list: Claude's connector directory rejects a tool
  // without a title and readOnlyHint/destructiveHint, and OpenAI's plugin review wants all three hints as
  // explicit booleans. registerApiTool's StaticbotToolAnnotations type enforces this at compile time;
  // this catches a tool registered around it.
  const titles = tools.map(({ title }) => title);
  assert.equal(new Set(titles).size, titles.length, "tool titles must be unique");
  for (const tool of tools) {
    assert(typeof tool.title === "string" && tool.title.trim(), `tool ${tool.name} must have a title`);
    assert.equal(tool.annotations?.title, tool.title, `tool ${tool.name} must repeat its title in annotations`);
    for (const hint of ["readOnlyHint", "destructiveHint", "openWorldHint"]) {
      assert.equal(typeof tool.annotations?.[hint], "boolean", `tool ${tool.name} must set ${hint} explicitly`);
    }
  }

  for (const tool of tools) {
    assert(tool.description, `tool ${tool.name} must have a description`);
    assert(tool.inputSchema, `tool ${tool.name} must have an input schema`);
    assert(tool.outputSchema, `tool ${tool.name} must have an output schema`);
    assert(
      tool.outputSchema.properties?.result,
      `tool ${tool.name} output schema must expose the structured API result`,
    );
  }

  // No tool may take credential material. A tool call's arguments are model output, so anything
  // accepted here is in the client provider's transcript before Staticbot sees it — and unlike a
  // broken description, a re-added secret argument breaks no build and fails no request. Staticbot's
  // API enforces the same rule for hosted-MCP credentials (SecretIntakeGuard), but this is the check
  // that fires in CI rather than in production.
  const SECRET_ARGUMENT_PATTERN =
    /secret|password|passwd|token|api[-_]?key|credential|private[-_]?key|service[-_]?account/i;
  for (const tool of tools) {
    for (const property of Object.keys(tool.inputSchema?.properties ?? {})) {
      assert(
        !SECRET_ARGUMENT_PATTERN.test(property),
        `tool ${tool.name} accepts a secret-shaped argument \`${property}\`. Secrets must not travel ` +
          `as tool arguments — route the user to the dashboard, or to the REST API from a shell.`,
      );
    }
  }
  for (const forbidden of ["provide_base44_secrets"]) {
    assert(
      !names.includes(forbidden),
      `tool ${forbidden} takes customer credential values and must not be registered`,
    );
  }

  // The pre-migration counterpart to a migration's pendingAction. Without it an agent has no state
  // to read before a migration exists, and falls back to whatever the descriptions narrate.
  const accountStatus = tools.find(({ name }) => name === "get_account_status");
  assert.equal(accountStatus?.annotations?.readOnlyHint, true, "account status must be read-only");
  assert.match(
    accountStatus?.description ?? "",
    /pendingAction/,
    "account status must tell agents to follow pendingAction",
  );
  assert.match(
    accountStatus?.description ?? "",
    /do not default to migration/i,
    "account status must stop agents assuming migration is the next step",
  );

  const createMigrationPath = tools.find(({ name }) => name === "create_migration");
  assert.match(
    createMigrationPath?.description ?? "",
    /call get_account_status/i,
    "migration creation must check readiness before gathering parameters",
  );

  const sourceRepositoriesPath = tools.find(({ name }) => name === "list_source_repositories");
  assert.match(
    sourceRepositoriesPath?.description ?? "",
    /not itself a decision to migrate/i,
    "repository discovery must not narrate migration as its follow-on",
  );

  const confirmMigration = tools.find(({ name }) => name === "confirm_migration");
  assert(confirmMigration?.inputSchema?.properties?.gateChoice, "confirm_migration must expose gateChoice");
  assert(confirmMigration?.inputSchema?.properties?.gateSelection, "confirm_migration must expose gateSelection");
  // Incident c5e7eb7b: one strategy answer silently started writes. At every gating level the answer only
  // builds the plan, and the follow-up CONFIRM must be its own approval — never chained.
  assert.match(
    confirmMigration?.description ?? "",
    /never chain the two calls/i,
    "confirm_migration must forbid chaining a strategy choice into a start",
  );
  const getMigration = tools.find(({ name }) => name === "get_migration");
  for (const type of ["REVIEW_PHASE", "REVIEW_DATA_ACCESS", "gatingLevel"]) {
    assert.match(getMigration?.description ?? "", new RegExp(type), `get_migration must explain ${type}`);
  }
  const completeJob = tools.find(({ name }) => name === "complete_migration_job");
  assert(completeJob?.inputSchema?.properties?.accessDefault, "complete_migration_job must expose accessDefault");
  assert(completeJob?.inputSchema?.properties?.accessOverrides, "complete_migration_job must expose accessOverrides");
  const setLevel = tools.find(({ name }) => name === "set_migration_gating_level");
  assert(setLevel, "set_migration_gating_level must be registered");
  assert.match(setLevel.description, /only when the user explicitly asks/i,
    "changing the gating level must be the user's call, never a way past a stop");
  assert(tools.find(({ name }) => name === "create_migration")?.inputSchema?.properties?.gatingLevel,
    "create_migration must expose gatingLevel");

  const createMigration = tools.find(({ name }) => name === "create_migration");
  assert.match(
    createMigration?.description ?? "",
    /call list_source_repositories \(no arguments\) before asking for any repository URL/i,
    "migration guidance must discover repositories across every connected account first",
  );
  assert.match(
    createMigration?.description ?? "",
    /call create_supabase_project/,
    "migration guidance must offer customer-owned Supabase project provisioning",
  );

  const createSupabaseProject = tools.find(({ name }) => name === "create_supabase_project");
  assert.equal(createSupabaseProject?.annotations?.readOnlyHint, false, "project creation mutates Supabase");
  assert.equal(createSupabaseProject?.annotations?.destructiveHint, false, "project creation is additive");
  assert.equal(createSupabaseProject?.annotations?.openWorldHint, true, "project creation changes an external account");
  assert.match(
    createSupabaseProject?.description ?? "",
    /explicit confirmation/i,
    "project creation must require confirmation of the external resource",
  );
  assert.match(
    createSupabaseProject?.description ?? "",
    /never returned through MCP/i,
    "project creation must keep the generated database password out of MCP",
  );

  const createTemplate = tools.find(({ name }) => name === "create_template");
  assert.match(
    createTemplate?.description ?? "",
    /private repositories are supported/i,
    "template guidance must state that connected private repositories are supported",
  );
  assert.match(
    createTemplate?.description ?? "",
    /list_source_repositories/,
    "template guidance must direct clients to repository discovery",
  );
  assert(
    createTemplate?.inputSchema?.properties?.sourceControlIntegrationInstanceId,
    "create_template must accept the integration the repository was discovered through",
  );

  assert(
    createTemplate?.inputSchema?.properties?.repoPath,
    "create_template must let callers select the app folder in a repository",
  );
  assert.match(createTemplate?.description ?? "", /webhook.*get_release_pipeline/s,
    "create_template must disclose the launch webhook and how to verify the production gate");

  const sourceRepositories = tools.find(({ name }) => name === "list_source_repositories");
  assert.equal(sourceRepositories?.annotations?.readOnlyHint, true, "repository discovery must be read-only");
  assert(
    sourceRepositories?.inputSchema?.properties?.integrationInstanceId,
    "repository discovery must accept an integration instance ID",
  );
  // Required would force agents to pick one account up front, which is the bug: the other
  // connected accounts' repositories then never appear.
  assert(
    !(sourceRepositories?.inputSchema?.required ?? []).includes("integrationInstanceId"),
    "repository discovery must default to every connected account",
  );
  assert.match(
    sourceRepositories?.description ?? "",
    /gitlab/i,
    "repository discovery must advertise that it is not GitHub-only",
  );
  assert.match(
    sourceRepositories?.description ?? "",
    /sourceLabel/,
    "repository discovery must tell agents where each repository is hosted",
  );

  // Kept registered for clients and cached skills pinned to the old name.
  const githubRepositories = tools.find(({ name }) => name === "list_github_repositories");
  assert.equal(githubRepositories?.annotations?.readOnlyHint, true, "GitHub repository discovery must be read-only");
  assert(
    githubRepositories?.inputSchema?.properties?.githubIntegrationInstanceId,
    "GitHub repository discovery must require an integration instance ID",
  );
  assert.match(
    githubRepositories?.description ?? "",
    /deprecated/i,
    "the GitHub-only alias must point clients at list_source_repositories",
  );

  // The guidance told agents to inspect the plan before authorizing an irreversible action, but no
  // tool exposed the endpoint — so the instruction could not be followed.
  const cleanTargetPlan = tools.find(({ name }) => name === "get_clean_target_plan");
  assert.equal(cleanTargetPlan?.annotations?.readOnlyHint, true, "inspecting a cleanup plan must be read-only");
  assert.equal(cleanTargetPlan?.annotations?.destructiveHint, false, "inspecting a plan removes nothing");
  assert(cleanTargetPlan?.inputSchema?.properties?.id, "the cleanup plan must be looked up by migration");

  const cleanTarget = tools.find(({ name }) => name === "clean_migration_target");
  assert.match(
    cleanTarget?.description ?? "",
    /get_clean_target_plan/,
    "destructive cleanup must point at the plan it should be authorized from",
  );
  assert.equal(cleanTarget?.annotations?.readOnlyHint, false, "target cleanup changes state");
  assert.equal(cleanTarget?.annotations?.destructiveHint, true, "target cleanup must be marked destructive");
  assert.deepEqual(
    cleanTarget?.inputSchema?.properties?.scope?.enum,
    ["DATABASE", "STORAGE", "PROJECT"],
    "target cleanup scopes must match the public API",
  );

  const awsTargets = tools.find(({ name }) => name === "list_aws_hosting_targets");
  assert.equal(awsTargets?.annotations?.readOnlyHint, true, "AWS target discovery must be read-only");
  assert.equal(awsTargets?.annotations?.destructiveHint, false, "AWS target discovery is not destructive");
  assert.equal(awsTargets?.annotations?.openWorldHint, false, "AWS targets are bounded to the user's org");
  assert(awsTargets?.inputSchema?.properties?.stackId, "AWS target discovery must accept stackId");

  const createDeployment = tools.find(({ name }) => name === "create_deployment");
  assert.deepEqual(
    createDeployment?.inputSchema?.properties?.deploymentType?.enum,
    ["APPLY", "PLAN"],
    "create_deployment must only offer modes supported by the API and worker",
  );
  assert(
    createDeployment?.inputSchema?.properties?.targetAccountId,
    "create_deployment must expose the AWS ownership choice as targetAccountId",
  );

  await client.callTool({ name: "get_account_status", arguments: {} });
  assert(
    apiRequests.some(({ method, url }) => method === "GET" && url === "/api/v1/me"),
    "account status must read the public v1 account endpoint",
  );

  const listResult = await client.callTool({ name: "list_templates", arguments: {} });
  assert.deepEqual(
    listResult.structuredContent,
    { result: [ownedTemplate] },
    "the default template list must return only organization-owned templates",
  );

  for (const [scope, expectedTemplates] of [
    ["BUILT_IN", [builtInTemplate]],
    ["ALL", [ownedTemplate, builtInTemplate]],
  ]) {
    const result = await client.callTool({ name: "list_templates", arguments: { scope } });
    assert.deepEqual(result.structuredContent, { result: expectedTemplates }, `template list scope ${scope}`);
  }

  const templateDetails = await client.callTool({
    name: "get_template",
    arguments: { id: builtInTemplate.id },
  });
  assert.deepEqual(
    templateDetails.structuredContent,
    { result: builtInDetails },
    "a built-in template must remain readable directly by ID",
  );

  const integrationInstanceId = "79f97fb7-51c4-4a70-8453-6c1d59d1efb1";
  await client.callTool({ name: "list_source_repositories", arguments: {} });
  assert(
    apiRequests.some(({ method, url }) => method === "GET" && url === "/api/v1/integrations/repositories"),
    "repository discovery with no argument must list every connected account",
  );

  await client.callTool({
    name: "list_source_repositories",
    arguments: { integrationInstanceId },
  });
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" &&
      url === `/api/v1/integrations/instances/${integrationInstanceId}/repositories`),
    "repository discovery with an instance must narrow to that account",
  );

  const recheckMigrationId = "00000000-0000-4000-8000-000000000042";
  await client.callTool({
    name: "recheck_migration_gate",
    arguments: { id: recheckMigrationId, action: "RECHECK_EXPORT" },
  });
  assert(
    apiRequests.some(({ method, url }) =>
      method === "POST" && url === `/api/v1/migrations/${recheckMigrationId}/recheck-export`),
    "RECHECK_EXPORT must go to the recheck-export endpoint, never to /confirm",
  );

  const approvedRevisionId = "00000000-0000-4000-8000-000000000055";
  const historyJobId = "00000000-0000-4000-8000-000000000056";
  for (const name of ["get_migration_execution_revisions", "get_migration_job_history"]) {
    assert.equal(tools.find(tool => tool.name === name)?.annotations?.readOnlyHint, true);
  }
  assert.equal(tools.find(tool => tool.name === "get_migration_discovery_report")?.annotations?.readOnlyHint, false,
    "get_migration_discovery_report can persist a proposed revision");
  const confirm = tools.find(tool => tool.name === "confirm_migration");
  assert(confirm?.inputSchema.properties?.approvedRevisionId, "confirmation must accept the reviewed revision");
  assert.match(confirm.description, /never substitute a revision automatically/i);
  await client.callTool({ name: "get_migration_discovery_report", arguments: { id: recheckMigrationId } });
  await client.callTool({ name: "get_migration_execution_revisions", arguments: { id: recheckMigrationId } });
  await client.callTool({ name: "get_migration_job_history",
    arguments: { id: recheckMigrationId, jobId: historyJobId, beforeVersion: 10, limit: 5 } });
  assert(apiRequests.some(({ method, url }) => method === "GET" &&
    url === `/api/v1/migrations/${recheckMigrationId}/discovery-report`));
  assert(apiRequests.some(({ method, url }) => method === "GET" &&
    url === `/api/v1/migrations/${recheckMigrationId}/execution-revisions`));
  assert(apiRequests.some(({ method, url }) => method === "GET" &&
    url === `/api/v1/migrations/${recheckMigrationId}/jobs/${historyJobId}/history?beforeVersion=10&limit=5`));
  await client.callTool({ name: "confirm_migration", arguments: { id: recheckMigrationId, approvedRevisionId } });
  const approvalRequest = apiRequests.at(-1);
  assert.equal(approvalRequest.method, "POST");
  assert.equal(approvalRequest.url, `/api/v1/migrations/${recheckMigrationId}/confirm`);
  assert.deepEqual(JSON.parse(approvalRequest.body), { approvedRevisionId });
  await client.callTool({ name: "confirm_migration",
    arguments: { id: recheckMigrationId, gateChoice: "USE_OFFICIAL_EXPORT", gateSelection: "export.sql" } });
  assert.deepEqual(JSON.parse(apiRequests.at(-1).body), { gateChoice: "USE_OFFICIAL_EXPORT", gateSelection: "export.sql" });
  await client.callTool({ name: "confirm_migration", arguments: { id: recheckMigrationId } });
  assert.equal(apiRequests.at(-1).body, "", "already approved, execution-compatible resumes must retain bodyless confirmation");
  const beforeStale = apiRequests.length;
  const staleApproval = await client.callTool({ name: "confirm_migration",
    arguments: { id: recheckMigrationId, approvedRevisionId: "00000000-0000-4000-8000-000000000057" } });
  assert.equal(staleApproval.isError, true, "a stale approval must remain an error");
  assert.match(JSON.stringify(staleApproval.content), /Discovery changed/);
  assert.equal(apiRequests.length, beforeStale + 1, "the tool must not refresh or approve a replacement automatically");
  const requestCount = apiRequests.length;
  const invalidPage = await client.callTool({ name: "get_migration_job_history",
    arguments: { id: recheckMigrationId, jobId: historyJobId, limit: 101 } });
  assert.equal(invalidPage.isError, true);
  const invalidApproval = await client.callTool({ name: "confirm_migration",
    arguments: { id: recheckMigrationId, approvedRevisionId: "not-a-revision" } });
  assert.equal(invalidApproval.isError, true);
  assert.equal(apiRequests.length, requestCount, "invalid pagination and revision IDs must not reach the API");

  // App secrets are readable — names and states, never values — by migration or by stack.
  const appSecrets = tools.find(({ name }) => name === "get_app_secrets");
  assert.equal(appSecrets?.annotations?.readOnlyHint, true, "get_app_secrets must be read-only");
  assert.match(appSecrets?.description ?? "", /never ask for them/i,
    "get_app_secrets must tell agents never to ask for secret values");
  const secretsMigrationId = "00000000-0000-4000-8000-000000000043";
  const secretsStackId = "00000000-0000-4000-8000-000000000044";
  await client.callTool({ name: "get_app_secrets", arguments: { migrationId: secretsMigrationId } });
  await client.callTool({ name: "get_app_secrets", arguments: { stackId: secretsStackId } });
  const secretsProjectId = "00000000-0000-4000-8000-000000000045";
  await client.callTool({ name: "get_app_secrets", arguments: { connectedProjectId: secretsProjectId } });
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" && url === `/api/v1/connected-projects/${secretsProjectId}/secrets`),
    "get_app_secrets by connected project must call the per-environment v1 endpoint",
  );
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" && url === `/api/v1/migrations/${secretsMigrationId}/secrets`),
    "get_app_secrets by migration must call the public v1 endpoint",
  );
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" && url === `/api/v1/migrations/secrets/by-stack/${secretsStackId}`),
    "get_app_secrets by stack must call the public v1 endpoint",
  );

  // Testing saved connection credentials takes no value and sends none back.
  const credentialTest = tools.find(({ name }) => name === "test_connection_credentials");
  assert.equal(credentialTest?.annotations?.readOnlyHint, false,
    "test_connection_credentials sends a credential-validation request to the provider");
  assert.match(credentialTest?.description ?? "", /Never ask for client IDs or secrets/,
    "test_connection_credentials must tell agents never to ask for credential values");
  assert.deepEqual(Object.keys(credentialTest?.inputSchema?.properties ?? {}).sort(),
    ["connectedProjectId", "connectorId", "migrationId"], "test_connection_credentials must take no credential values");
  await client.callTool({ name: "test_connection_credentials",
    arguments: { migrationId: secretsMigrationId, connectorId: "calendar" } });
  await client.callTool({ name: "test_connection_credentials",
    arguments: { connectedProjectId: secretsProjectId, connectorId: "calendar" } });
  assert(
    apiRequests.some(({ method, url }) => method === "POST"
      && url === `/api/v1/migrations/${secretsMigrationId}/secrets/connections/calendar/check`),
    "test_connection_credentials by migration must call the public v1 check",
  );
  assert(
    apiRequests.some(({ method, url }) => method === "POST"
      && url === `/api/v1/connected-projects/${secretsProjectId}/secrets/connections/calendar/check`),
    "test_connection_credentials by connected project must call the project's v1 check",
  );

  await client.callTool({
    name: "list_github_repositories",
    arguments: { githubIntegrationInstanceId: integrationInstanceId },
  });
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" &&
      url === `/api/v1/migrations/integrations/instances/${integrationInstanceId}/github-repositories`),
    "the GitHub-only alias must keep calling the endpoint older clients expect",
  );

  await client.callTool({
    name: "list_supabase_organizations",
    arguments: { supabaseIntegrationInstanceId: integrationInstanceId },
  });
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" &&
      url === `/api/v1/migrations/integrations/instances/${integrationInstanceId}/supabase-organizations`),
    "Supabase organization discovery must call the public v1 endpoint",
  );

  await client.callTool({
    name: "list_supabase_regions",
    arguments: { supabaseIntegrationInstanceId: integrationInstanceId },
  });
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" &&
      url === `/api/v1/migrations/integrations/instances/${integrationInstanceId}/supabase-regions`),
    "Supabase region discovery must call the public v1 endpoint",
  );

  await client.callTool({
    name: "create_supabase_project",
    arguments: {
      supabaseIntegrationInstanceId: integrationInstanceId,
      name: "Migrated app",
      organizationId: "supabase-org",
      region: "eu-central-1",
    },
  });
  assert(
    apiRequests.some(({ method, url, body }) =>
      method === "POST" &&
      url === `/api/v1/migrations/integrations/instances/${integrationInstanceId}/supabase-projects` &&
      JSON.stringify(JSON.parse(body)) === JSON.stringify({
        name: "Migrated app",
        organizationId: "supabase-org",
        region: "eu-central-1",
      })),
    "create_supabase_project must forward the confirmed project fields unchanged",
  );

  await client.callTool({
    name: "get_supabase_project_status",
    arguments: {
      supabaseIntegrationInstanceId: integrationInstanceId,
      projectRef: "new-project-ref",
    },
  });
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" &&
      url === `/api/v1/migrations/integrations/instances/${integrationInstanceId}/supabase-projects/new-project-ref/status`),
    "Supabase project polling must call the public v1 lifecycle endpoint",
  );

  await client.callTool({
    name: "create_template",
    arguments: {
      repoLink: "https://gitlab.com/group/project",
      repoPath: "apps/web",
      sourceControlIntegrationInstanceId: integrationInstanceId,
    },
  });
  assert(
    apiRequests.some(({ method, url, body }) =>
      method === "POST" && url === "/api/v1/templates" &&
      body.includes(`"sourceControlIntegrationInstanceId":"${integrationInstanceId}"`)),
    "create_template must forward the integration the repository was discovered through",
  );

  assert(
    apiRequests.some(({ method, url, body }) =>
      method === "POST" && url === "/api/v1/templates" &&
      JSON.parse(body).repoPath === "apps/web"),
    "create_template must forward the selected app folder to the import API",
  );
  assert(
    apiRequests.every(({ method, url, body }) =>
      method !== "POST" || url !== "/api/v1/templates" || !("launch" in JSON.parse(body))),
    "create_template must not request launch setup, which registers a webhook, unless asked",
  );
  for (const launch of [true, false]) {
    await client.callTool({ name: "create_template", arguments: { repoLink: "https://github.com/owner/launch-app", launch } });
    const { method, url, body } = apiRequests.filter((request) => request.url === "/api/v1/templates").at(-1);
    assert.equal(method, "POST"); assert.equal(url, "/api/v1/templates");
    assert.deepEqual(JSON.parse(body), { repoLink: "https://github.com/owner/launch-app", launch },
      "create_template must forward the explicit launch choice");
  }

  const migrationId = "0b4f2a27-6d19-4a3b-9a1e-2c7d5f8e9b03";
  await client.callTool({ name: "get_clean_target_plan", arguments: { id: migrationId } });
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" && url === `/api/v1/migrations/${migrationId}/clean-target-plan`),
    "the cleanup plan must read the live v1 endpoint rather than reusing discovery state",
  );

  const stackId = "4b6cc471-b50f-40d5-bfa9-72d86e32f130";
  await client.callTool({ name: "list_aws_hosting_targets", arguments: { stackId } });
  assert(
    apiRequests.some(({ method, url }) =>
      method === "GET" && url === `/api/v1/aws/hosting-targets?stackId=${stackId}`),
    "AWS target discovery must call the public v1 endpoint with stackId",
  );

  await client.callTool({
    name: "create_deployment",
    arguments: { stackId, deploymentType: "PLAN", targetAccountId: "123456789012" },
  });
  const selectedAwsRequest = apiRequests.find(({ method, url, body }) =>
    method === "POST" && url === "/api/v1/deployments" && body.includes("123456789012"));
  assert(selectedAwsRequest, "create_deployment must forward a selected AWS account");
  assert.deepEqual(
    JSON.parse(selectedAwsRequest.body),
    { stackId, deploymentType: "PLAN", targetAccountId: "123456789012" },
    "create_deployment must forward the AWS picker value unchanged",
  );

  await client.callTool({ name: "create_deployment", arguments: { stackId } });
  const defaultDeploymentRequest = apiRequests.at(-1);
  assert.equal(defaultDeploymentRequest.url, "/api/v1/deployments");
  assert.deepEqual(
    JSON.parse(defaultDeploymentRequest.body),
    { stackId, deploymentType: "APPLY" },
    "create_deployment must omit targetAccountId when no AWS choice was supplied",
  );

  console.log(`MCP smoke test passed: ${tools.length} tools registered`);
} finally {
  await client.close();
  await new Promise((resolve, reject) => {
    apiServer.close((error) => error ? reject(error) : resolve());
  });
}
