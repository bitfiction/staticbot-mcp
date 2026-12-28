# Staticbot MCP server

Give Codex, Claude, Cursor, and other MCP-compatible agents safe access to [Staticbot](https://www.staticbot.dev). The server exposes typed tools for deploying websites, migrating application backends, and operating continuous sync while Staticbot keeps credentials and long-running workflow state outside the model context.

## Set up a coding agent

Paste this into your coding agent:

```text
Set up Staticbot in this coding agent using the guide at https://github.com/bitfiction/staticbot-mcp/blob/main/INSTALL.md. Install the Staticbot plugin, then start the Staticbot sign-in so I can approve it in my browser.
```

[INSTALL.md](INSTALL.md) has a section for each agent. Claude Code signs in through the browser;
Codex and other agents use a Staticbot API key for now.

## Use Staticbot in ChatGPT or Claude

For ChatGPT, [open Staticbot in the ChatGPT plugin directory](https://chatgpt.com/plugins/plugin_asdk_app_6ae3b22b73dc8191b2830ef4b1770d7d), choose **Add**, and sign in to Staticbot. For Claude, [open Staticbot in Claude's plugin directory](https://claude.ai/plugins/id/e18c52ab-b343-4b2c-8cc1-a2f717f73cc8%40anthropic-plugin-directory), choose **Add**, and sign in. These native plugins connect to Staticbot's hosted server; no API key or local process is needed.

Follow the [ChatGPT connection walkthrough](https://www.staticbot.dev/platform/connect/chatgpt) or [Claude connection walkthrough](https://www.staticbot.dev/platform/connect/claude) for screenshots, manual connector setup, and the migration prompt. After connecting, try a read-only request such as “Use Staticbot to check my account status and list missing connections. Don't change anything.” To start a migration rehearsal, ask “Guide me through a test migration for my Lovable app. Explain each step and stop for my approval before making changes.”

## Two ways to connect

**Connect the hosted server.** ChatGPT and Claude chat use their native plugins linked above, or
their manual connector setup, through Staticbot's registered OAuth clients at this endpoint. The
Claude Code plugin also uses the hosted server; Lovable's Connectors screen registers itself.

```text
https://mcp.staticbot.dev/mcp
```

Sign in to Staticbot and review the requested access. If you need an account, choose Register or
sign in with Google.

**Run it locally** — for coding agents or other clients that launch MCP servers as a local process.
This is the API-key workflow documented below; it needs Node.js 20 or newer and a Staticbot API key from
[app.staticbot.dev/developer](https://app.staticbot.dev/developer).

Both transports share a tool registry, and the npm package and hosted deployment can be on
different versions. The hosted server acts as the person who authorized it and never sees an API
key. The local server uses the API key you give it.

## Install as a Codex plugin

This repository is also a Codex plugin. Its manifest bundles the Staticbot MCP server with focused skills:

- `guided-migration` is the local skill for the [website's migration prompt](https://www.staticbot.dev/). ChatGPT and Claude can read the workflow through `get_guided_migration_workflow` on the hosted connector. It guides account setup, runs or resumes a Lovable or Base44 test migration, and prepares a cutover plan when requested.
- `deploy-web-app-with-staticbot` deploys a repository without making the agent choose a cloud provider. Staticbot analyzes the repo, classifies the workload, and selects the supported AWS or Cloudflare target plus its customer-owned or Staticbot-managed ownership model.
- `migrate-vibe-coded-app` moves Base44, Lovable, Bolt, or Firebase backends to customer-owned Supabase infrastructure with discovery and approval gates.
- `sync-vibe-coded-app` keeps migrated projects synchronized while preserving destructive-change review.
- `change-my-app` changes an app already on Staticbot through commits to its repository, and follows each commit to the preview and the live site.
- `live-migrate-ai-built-app` cuts a live Lovable or Base44 app over to the migrated stack during a planned maintenance window: test migration, cutover plan, maintenance page, source write freeze, fresh final copy, verification, and domain switch. The builder-specific freeze steps are in `live-migrate-lovable-app` and `live-migrate-base44-app`.

The general `staticbot` skill remains available as a direct REST API fallback.

Add the public GitHub marketplace, then install Staticbot:

```bash
codex plugin marketplace add bitfiction/staticbot-mcp
codex plugin add staticbot@staticbot
```

Restart the ChatGPT desktop app or Codex after adding the marketplace if Staticbot does not appear immediately. This preview plugin uses the local MCP transport, so set `STATICBOT_API_KEY` in the environment that launches the app.

### Codex reports `url is not supported for stdio`

Codex merges same-named MCP entries across trusted project and user configuration. A
`[mcp_servers.staticbot]` entry with `command` in a project’s `.codex/config.toml` and a
same-named entry with `url` in `~/.codex/config.toml` produce one invalid server definition.
Keep one transport per server name. If you have an authorized hosted connection as well
as a local one, give the hosted entry a distinct name such as `staticbot-hosted`. That
resolves configuration loading. Hosted sign-in still requires a callback registered for
the client you use. [Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp?surface=cli#configure-with-configtoml)

## Install as a Claude Code plugin

Claude Code does not require Staticbot to be accepted into a central plugin registry. This repository's marketplace lists two variants of the plugin:

| Plugin | Connects to | Sign-in |
| --- | --- | --- |
| `staticbot@staticbot` | the hosted server, `https://mcp.staticbot.dev/mcp` | your Staticbot account, in the browser |
| `staticbot-local@staticbot` | `@staticbot/mcp` started on your machine with `npx` | a Staticbot API key in `STATICBOT_API_KEY` |

Install the hosted one and sign in:

```bash
claude plugin marketplace add bitfiction/staticbot-mcp
claude plugin install staticbot@staticbot
claude mcp login plugin:staticbot:staticbot
```

The sign-in uses the registered `staticbot-claude-code` client and returns to
`http://localhost:47821/callback`, so port 47821 must be free while you sign in. The hosted plugin is
the same bundle as the Claude directory listing (`plugins/staticbot/`).

`staticbot-local` runs the same tools with an API key and also carries the direct REST API skill. It
starts the published `@staticbot/mcp` package with `npx` and inherits the environment that launched
Claude Code; `STATICBOT_API_URL` remains optional for self-hosted or local Staticbot APIs. Install one
variant, not both.

**Installed `staticbot@staticbot` before 2026-12-12?** That name used to be the API-key plugin. After
your next marketplace update it connects to the hosted server instead: sign in with the
`claude mcp login` command above, or switch to `staticbot-local@staticbot` to keep using your API key.

The installed skills are namespaced by the plugin. For example, use `/staticbot:deploy-web-app-with-staticbot`, `/staticbot:migrate-vibe-coded-app`, `/staticbot:sync-vibe-coded-app`, or `/staticbot:live-migrate-ai-built-app` (`/staticbot-local:…` for the local variant). Restart Claude Code or run `/reload-plugins` after installation if the plugin is not immediately available.

## Configure your MCP client directly

### Hosted (OAuth)

Add `https://mcp.staticbot.dev/mcp` to your chat app:

- ChatGPT uses `staticbot-openai`. [ChatGPT setup](https://www.staticbot.dev/platform/connect/chatgpt)
- Claude chat uses `staticbot-claude`. Leave Claude's automatic registration unselected. [Claude setup](https://www.staticbot.dev/platform/connect/claude)
- Lovable needs no client ID: add an MCP server on its Connectors screen and keep OAuth. [Lovable setup](https://www.staticbot.dev/platform/mcp-server#lovable)
- Claude Code uses `staticbot-claude-code` through the Staticbot plugin, which names the client and its
  fixed callback port (47821). [Install the Claude Code plugin](#install-as-a-claude-code-plugin)

Each client's callback URL must be registered with Staticbot. Automatic client registration is
accepted only for Lovable's callback, so any other client that tries to register itself is
refused. Use the local API-key setup below for other clients that can run a local MCP process,
including Codex. All guides: [MCP setup overview](https://www.staticbot.dev/platform/mcp-server#assistant-setup).

### Local (API key)

Add the published package to your project or global MCP configuration:

```json
{
  "mcpServers": {
    "staticbot": {
      "command": "npx",
      "args": ["-y", "--package=@staticbot/mcp", "staticbot-mcp"],
      "env": {
        "STATICBOT_API_KEY": "sk-your-api-key-here"
      }
    }
  }
}
```

Hosted Staticbot at `https://app.staticbot.dev` is the default. Do not set `STATICBOT_API_URL` for the hosted service; override it only when using a self-hosted or local Staticbot API.

Keep the API key in your MCP client's secret or environment configuration. Do not paste it into chat or commit it to a repository.

## What agents can do

The server groups its tools around user outcomes:

- Analyze a public website URL for its platform, backend and supported migration/hosting paths, without requiring connected integrations
- Inspect templates, stacks, deployments, and integration connections
- Resolve the repository to work on from a connected GitHub or GitLab account, private repositories included
- Create and monitor static-site and SSR deployments
- Inspect deployment DNS, safely push deployment-owned records to linked Cloudflare zones, and recheck custom-hostname verification
- Choose where a Cloudflare Workers app is hosted — Staticbot's account, or the user's own connected Cloudflare account — and check a hostname is deployable before creating anything
- Choose whether an AWS-hosted static site is deployed into Staticbot's managed account or the user's own connected AWS account
- Create a customer-owned Supabase project, wait until it is healthy, and use it as a migration target
- Migrate Lovable, Bolt, Firebase, and Base44 projects to Supabase targets
- Inspect migration discovery results and guide users through approval and choice gates
- Set a migration's live-app URL, read its scan and inspect retained live-commit comparisons
- Compare Base44 and migrated Supabase data table by table, counts only, before a switch
- Create previews and download portable migration packages
- Build connected-project previews, switch live deployment to the builder branch, or sync a migration preview onto live
- Inspect shared repository-webhook scope and explicitly set up, reset or disable GitHub push automation
- Trigger, review, retry, or skip continuous-sync runs
- Roll back or redeploy a website using valid pinned versions returned by Staticbot

The tool schemas and descriptions are the runtime contract seen by MCP clients. They contain the operational instructions an agent needs at the moment it selects a tool.

### Website URL checks

`scan_website` starts or reuses an authenticated workspace check through `POST /api/v1/site-scans`.
It needs a Staticbot account but no repository, database, or cloud integration. Poll the returned
`scan.id` with `get_website_scan` (`GET /api/v1/site-scans/{id}`), waiting `pollAfterMs` between
requests while the scan is queued or running. Terminal results include detection, support and
hosting/migration estimates, or an explicit failure. A check never starts a deployment or migration.

This uses the existing workspace scanner with its quotas, cache, target throttle, bounded queue and
public-address protections. The anonymous marketing-page API keeps its separate Turnstile flow.
API/MCP results contain the customer summary rather than raw extracted scripts or contact history.

### Connected-project operations

For a project's first hosting launch, call `get_connected_project_launch` with its attached release
template. Present the inspected backend, domain and sign-in choices, then call
`launch_connected_project` with the exact template version/state and explicit confirmation.
`CONFIGURED` means the new stack is linked to the project and its Live pipeline stage; it has not
been deployed. Continue with `create_deployment` using that stack ID, then `start_deployment`, when
authorized. Existing hosting and stale plans return 409; inspect the current state before proceeding.
These launch endpoints require the backend and MCP release described in the capability audit.

Read `get_connected_project_operations` before preview/live/webhook changes. It returns the current
builder/live branches, effective role permissions and repository-webhook consumers. Mutation tools
require explicit confirmation; live operations require those exact branch names and webhook actions
require the returned repository configuration ID. A changed target returns 409 and needs fresh
inspection and approval. Feature flags, workspace roles, persisted-link validation and agency-client
restrictions remain enforced by the backend. Webhook reset/deletion uses the existing best-effort
upstream removal, so a local configuration change is not proof that GitHub deleted the old hook.
`get_connected_project_audit` answers "when and by whom did this project start deploying branch X":
every live-branch switch is recorded with its actor, channel (UI or API/MCP) and from/to branch. The
switch is refused when Staticbot reads the builder branch and finds it lacks the migrated backend.
`switch_connected_project_back_to_mirror` is the way back: the project deploys `staticbot/live` again, its
proven preview is promoted when the mirror already contains the builder branch, and otherwise a catch-up
sync runs first while production keeps serving the builder branch.

`get_connected_project_connectors` lists the external services the app depends on, per backend environment,
and how far each connection's setup has got. Missing evidence is reported as unknown, never as "none".

The backend route must be deployed before enabling these tools in the hosted MCP server. See the
[capability audit](CAPABILITY-PARITY.md) for the remaining dashboard/API differences.

### Production-preview checks

`get_connected_project_preview_verification` reads a saved report for the exact build and settings.
Inspect `current`, `state`, `scope` and each category. `COMPLETED` build status is separate from
runtime evidence; `PARTIAL` means checks still need verification. `STALE` and `REBUILD_REQUIRED`
never prove the current preview works. Reads do not probe or queue work.

`recheck_connected_project_preview` queues a passive browser check using the exact deployment,
build and settings keys from that report. It does not deploy, submit forms, sign users in or
intentionally invoke workflows. Changed targets return 409. Poll the read tool after queueing.
Signed-in behavior, social callbacks, server functions, scheduled execution, data permissions and
the deployed shim revision remain unverified until a suitable probe supplies evidence.

Current failures appear in `list_pending_actions`; the dashboard links them to Preview checks under
the production-preview row. Coverage gaps remain visible without generating repeated alerts.
Release the worker, then the app/API, then the hosted/package MCP changes before using these tools.

### Platform updates and pending actions

`list_pending_actions` and `list_platform_updates` expose the same post-migration fixes as the project's
Sync tab. `check_platform_updates` refreshes the evidence and may enqueue approved automatic fixes;
it is a mutating operation. `apply_platform_updates` applies the selected fixes only after the user
approves the returned effects. Customer-owned branches get pull requests, never direct pushes.
`dismiss_platform_update` declines optional fixes; required fixes cannot be dismissed.
`refresh_platform_update` re-runs the read-only refresh of an update marked `canRefresh` (Refresh account
connections); it installs nothing and changes no credentials or user connections.
`restore_platform_update_functions` undoes an update's backend function rebuild when its entry has
`functionsRestore.available`: the earlier function files go back on Staticbot's branch and are redeployed
as they were. Secrets, settings and the frontend part of the update stay as they are; confirm first. Follow the
returned sync run and PR links. The server feature flag may keep these operations disabled during rollout.

### Backend controls and source updates

`get_backend_workflows` inspects the shared backend for exactly one connected project or migration.
Present every affected stage and the observed flags before using `operate_backend_workflows`.
These controls manage Staticbot's migrated Base44 scheduler on Supabase Cloud, and `ACTIVATE_SCHEDULES`
switches on the cron jobs a migration from any source staged inactive. Unknown outcomes remain unknown
and are never retried automatically.

`get_change_status` follows one pushed commit: waiting, syncing, building, in the preview, awaiting
sign-off or live, with the reason for a wait or failure and the one next step. It reads only, and
waits up to 45 seconds by default (90 with a longer client timeout) for the stage to change.

For tracked feature branches, inspect `list_connected_project_previews` and
`get_feature_branch_preview_settings`. A build requires the exact commit and build hint, including
any preview removed by the plan limit. Automatic settings keep the existing hosting-plan limits.
`trigger_sync` optionally redeploys all functions only after explicit confirmation; normal sync
requests stay compatible.

`preview_migration_source_update` resolves a chosen template version to its exact commit without
applying it. `update_migration_source` requires approval of that exact pair and prepares a new plan
for separate review; it does not approve target writes.

For a frontend hosted elsewhere, inspect `get_external_auth_domain` before approving its exact
backend and new public origin through `set_external_auth_domain`. This changes authentication
configuration, not frontend hosting or DNS. Even an UPDATED result needs real sign-in, reset and
magic-link testing.

### Cutover status and late source changes

`get_connected_project_cutover` reads retained Switch-tab evidence without starting a check.
`check_connected_project_cutover` scans the live app and checks the old backend for late writes;
it never copies data. Unknown, blocked or truncated checks remain qualified.

For Base44 catch-up, present the source, target, copy window and copy mode before using
`copy_connected_project_late_changes`. `INSERT_ONLY` leaves differing target records for review;
`FULL_UPDATE` overwrites them. Both require `confirmed=true` and the exact inspected `stateVersion`
as `expectedState`. A 409 requires new inspection and approval. Follow the returned sync run;
never retry an unknown outcome automatically.

`mark_cutover_conflicts_reviewed` requires a separate, explicit user decision about that copy's
conflicts. It advances Staticbot's watch window and does not repair database records. Partial
conflict lists require review of the remaining results in the dashboard. These additions need
the corresponding backend and hosted MCP release before clients can use them.

`get_data_comparison` reads the latest Base44-to-Supabase comparison as counts only: comparable
tables, run status and per-table Base44/Supabase/identical/missing/different/supabaseOnly/needsReview
numbers. Records stay in the browser at the returned `browserUrl`. User accounts are not compared,
files are compared by link, access rules and sign-in are not checked, `supabaseOnly` is not an error,
and the counts are no ready-to-go-live verdict — say what `limitations` lists. `start_data_comparison`
starts a comparison of every imported table, or the ones the user named. It changes no records but
holds the project while it runs: other operations are refused, queued syncs wait, and a second start
returns 409. Poll `get_data_comparison` after the returned `runId`. Reading counts needs read access;
starting needs write access and the person's role. These routes need the app's `1.9.381` release or newer.

## Example requests

- “Deploy this repository with Staticbot and tell me what DNS records I need.”
- “Push this deployment's required records to my linked Cloudflare zone, then recheck verification.”
- “Migrate my Base44 app to my Supabase project. Stop for approval before making changes.”
- “Show me what changed in the latest sync run and explain any destructive SQL.”
- “List valid rollback versions for this deployment, but do not roll back yet.”

## Safety contract

Staticbot tools are designed around explicit human control:

- Discovery results are presented before a migration is confirmed.
- Choice gates are shown to the user instead of being silently defaulted.
- Destructive sync changes pause for review.
- Failed work is explained before an agent retries or skips it.
- Rollbacks use an exact version returned by `list_rollback_versions` and require confirmation.
- Platform updates are applied only after the user has seen each update's `whatApplyingDoes` and
  approved it; a required update is not approval. Customer branches get pull requests, never pushes.
- Long-running operations return durable state that can be resumed across agent sessions.
- The hosted server acts strictly as the person who authorized it, within the permissions they
  granted, and can reach nothing outside their own organization.

Use `get_migration_overview` for lightweight status polling. It returns phase/job counts, saved-report metadata, jobs needing attention and preview status, with `version` and `pollAfterMs`. It never loads raw payloads or changes the migration. Use `get_migration`, `get_migration_jobs`, discovery reports and job history for all existing technical details and before routing an action.

Migration tools are shared by the local API-key and hosted OAuth servers. Before routing any action,
check `executionCompatibility.locked`: locked runs cannot resume or retry, even if their old status
is `IN_PROGRESS`. Reports/history remain readable; start a new migration with fresh discovery and
prefer a clean target after previous writes. Hosting and Continuous Sync have independent lifecycles.

For customer-owned native Supabase sources, explicitly select `sourceIntegrationInstanceId`
independently of the target `supabaseIntegrationInstanceId`. One connection may own both projects,
or each project may use a different connection; source and target projects must differ. Lovable
Cloud has no source Management API connection and never borrows the target connection.

When a migration response contains `pendingAction`, the client should treat it as the source of truth for the next step. Clients should not hard-code Staticbot's internal pipeline phases.

Migration discovery can expose two additional reviewed actions. `preFlightGate` contains the exact
export-versus-replay choices an agent must present before calling `confirm_migration` with the
selected `gateChoice`. `targetConflictReport` lists objects already present on the target and offers
database, Storage, or whole-project cleanup. `clean_migration_target` is irreversible and requires
separate confirmation of both the exact scope and returned target project ref.

Before approval, `inspect_migration_source` can queue deeper inspection when the discovery report
offers it. Committing and deploying the helper in the source account requires explicit authorization
with `authorizeHelperDeployment: true`. Review the refreshed report before approving target writes.
`list_migration_discovery_revisions` and `get_migration_discovery_revision` expose retained reports;
execution revisions and job history preserve the evidence of past attempts.

`get_migration_handoff_report` returns Markdown with gaps, manual actions, remediation prompts,
a names-only secret checklist, preview and current execution evidence. An optional discovery
revision does not select historical execution. Migrated schedules remain staged inactive; the
customer approves activation at cutover, through `operate_backend_workflows` (`ACTIVATE_SCHEDULES`) or by
running the report's guarded activation SQL when available. Both run the same SQL and preserve
source-disabled jobs. Resolve staging errors before activation; reading a report never activates jobs.

`get_app_secrets` lists the app's secrets and per-user account connections (Google, Dropbox) by name
and state, never a value. `test_connection_credentials` asks the provider whether it recognises the
OAuth client the user saved for one connection, the dashboard's "Test credentials". It takes and returns
no credential value; the user enters values only in the dashboard at the returned `browserUrl`.

## Staticbot skills

The repository includes focused deployment, migration, and Continuous Sync skills plus a [general Staticbot Skill](https://github.com/bitfiction/staticbot-mcp/tree/main/skills/staticbot) for Codex or Claude environments that can operate the REST API directly without an MCP server. The direct-API workflow fetches the live OpenAPI contract and applies the same approval and credential-handling rules.

Use the MCP package when your client supports MCP. Use the Skill when direct API access from a command-line agent is more appropriate.

## Environment variables

These apply to the local server. The hosted server needs none of them.

| Variable | Required | Default | Purpose |
|---|---:|---|---|
| `STATICBOT_API_KEY` | Yes | — | Authenticates requests to Staticbot |
| `STATICBOT_API_URL` | No | `https://app.staticbot.dev` | Override only for a self-hosted or local API |

## Documentation

- [Staticbot website](https://www.staticbot.dev)
- [Interactive API reference and API keys](https://app.staticbot.dev/developer)
- [npm package](https://www.npmjs.com/package/@staticbot/mcp)
- [Contributing and local verification](https://github.com/bitfiction/staticbot-mcp/blob/main/CONTRIBUTING.md)

## License

MIT

### App problem reports

Use `report_app_bug` with a connected project ID and a symptom to start a read-only investigation.
Known-issue matching is free. `allowAiDiagnosis` defaults to false; set it to true only after approval
of the 2-credit price. Staticbot-owned findings and failed/refused diagnoses are free. The tool waits
45 seconds by default (up to 90 with a longer client timeout), then returns the saved report ID and dashboard link. Continue with `get_bug_report`
using that ID; omit `reportId` to list the project's reports. A pending response is not a diagnosis,
and applying a known platform fix remains a separate approved action. Requires the app feature flag.


Frontend findings can offer a repair preview: read `get_bug_fix_preview`, confirm the separate AI credit price and shared-backend warning with the customer, then call `prepare_bug_fix_preview`. Staticbot reviews the repair before building it. The linked request appears in the dashboard's report and Changes tab; customers test it there and choose whether to promote or discard it. Backend and database findings keep their platform-fix or manual steps.

After the customer deploys the promoted repair and repeats the original steps on the live app, `record_bug_fix_check` records their explicit result. Build or promotion success alone must never be treated as confirmation that a bug is fixed.
