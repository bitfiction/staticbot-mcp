---
name: migrate-vibe-coded-app
description: Migrate applications from Base44, Lovable, Bolt, or Firebase to customer-owned Supabase infrastructure using Staticbot. Use when the user wants to leave an app builder, remove vendor lock-in, move database/auth/storage/functions, create a migration preview, switch the backend, or continue development outside the original platform.
---

# Migrate a Vibe-Coded App

Use Staticbot MCP tools when available.
<!-- claude-plugin: omit -->
If they are unavailable and the `staticbot` direct API skill is installed, read it before using its REST helper.
<!-- claude-plugin: end -->
Otherwise ask the user to connect Staticbot.

Read [references/migration-workflow.md](references/migration-workflow.md) for source-specific preparation and action routing.

## Confirm this is the path the user wants

Call `get_account_status` first. It reports what is connected and a `pendingAction`:

- `CONNECT_SOURCE_CONTROL` / `CONNECT_DATABASE` — a migration cannot be created. Give the user the `url` and stop; do not walk them through migration planning they cannot act on.
- `CHOOSE_PATH` — confirm the user wants to move off their builder's backend, not simply to host the repository. Hosting (`start_hosting`, the deploy skill) changes nothing about the app's backend and is the right answer for "put this online". Migration is for leaving the builder's backend behind. Asking costs one sentence; guessing costs a wrong multi-phase pipeline.

A request to list repositories, templates, or integrations is not a request to migrate.

When the app already has live users and the request is to switch production, move the domain, or plan a maintenance window, use the `live-migrate-ai-built-app` skill. It runs this skill for the test and final migrations and adds the cutover around them.

## Preserve human control

- Start with non-mutating discovery of integrations, repository/template metadata, source configuration, and target projects.
- Never ask the user to paste credentials into chat or write secrets into the repository. Use connected integrations; the user enters credential values in the dashboard, never in MCP tool arguments.
- After `create_migration`, stop when discovery reaches `PAUSED_FOR_APPROVAL`. Fetch `get_migration_discovery_report` and jobs, present its coverage, unknown areas, findings, proposed work and approval blockers, then obtain explicit approval and pass its exact `revisionId` as `approvedRevisionId` to `confirm_migration`. A stale-plan 409 requires a fresh report and a new approval; never substitute revisions automatically.
- Check `get_migration.executionCompatibility.locked` before following any action. If true, show its message or `blockedReason` and stop migration mutations and execution polling, even for an old `IN_PROGRESS` status. Reports and history remain readable; start a new migration with fresh discovery and preferably a clean target after previous writes. Never bypass or reset execution/helper version pins. Hosting and Continuous Sync have independent lifecycles.
- For customer-owned native Supabase, explicitly select the source Supabase connection as `sourceIntegrationInstanceId`, independently of the target `supabaseIntegrationInstanceId`. They may be the same integration with different projects, or different integrations with different projects. Lovable Cloud has no source Management API connection: omit the source selector and never borrow the target connection.
- Before plan approval, read the report's `sourceInspection`. Offer `inspect_migration_source` only when supported and available; if already in progress, poll. It commits and deploys a helper in the source, so obtain explicit source-change authorization and pass `authorizeHelperDeployment: true`. Afterwards review the refreshed report before approval.
- Follow `pendingAction` from `get_migration`; do not hard-code phase progression or choose a default at a choice gate.
- Every stop is the user's decision. `CONFIRM` starts writes to the target and needs its own approval — never chain it onto a strategy answer. `REVIEW_PHASE` and `REVIEW_DATA_ACCESS` (GUARDED migrations, the default here) are relayed to the user, not completed for them. Change `gatingLevel` only when the user asks.
- When `targetConflictReport.clashesFound` is true, call `get_clean_target_plan` and present its live rows and `confirmationProjectRef` — the conflict report on the migration is a discovery-time snapshot, and the target may have changed since. If it reports `available: false`, give the user `unavailableReason` rather than attempting the call. Cleaning is irreversible: obtain explicit confirmation for the exact scope and `confirmationProjectRef` before `clean_migration_target`. If the user declines cleanup, record that decision in the conversation and continue only through the action they explicitly select.
- When `preFlightGate` is present, present its enabled actions and consequences verbatim. Pass only the user's selected action ID as `gateChoice`; never default to the recommendation. If target conflicts and a strategy gate coexist, resolve the cleanup decision first, wait for any cleanup to complete, then present the strategy gate.
- Present preview and backend-switchover choices with their consequences. Nothing about a preview authorizes production switchover.
- Use `get_migration_live_site` to inspect the migration-linked app scan, and `set_migration_live_site` only for a URL the user supplies for that migration. `get_migration_live_commit_check` reads retained comparison evidence: preserve `checkedAt`, and treat UNKNOWN or no result as missing evidence. Setting a URL does not approve migration writes or prove the app matches its repository.
- When the user chooses frontend deployment with Staticbot, let Staticbot analyze the repository and select the supported AWS or Cloudflare target plus its ownership model. Do not promise S3/CloudFront merely because the migration skill historically used AWS.
- Read `failureBanner.retryable` before retrying. Explain the impact and get confirmation before skipping work.

Use `get_migration_overview` for routine status polling and respect its `pollAfterMs` (0 means stop). Compare its `version`; load `get_migration` and the relevant full jobs/report tools when it changes or before routing a user action. The overview does not replace review of the exact current discovery report or authorize any writes. Poll long-running work at a moderate interval. Stop at terminal status or a user-action gate. On completion, report preview/live URLs, skipped jobs, partial failures, package availability, and manual follow-up from `get_migration_handoff_report`. It supplies Markdown evidence, a names-only secret checklist, remediation prompts and guarded cron activation SQL when available. Reading it does not activate schedules. Use `list_migration_discovery_revisions`, `get_migration_discovery_revision`, `get_migration_execution_revisions` and `get_migration_job_history` to inspect retained evidence without changing execution.

## Source recovery and SQL syntax fixes

- For missing original source-snapshot metadata, inspect `get_migration_source_recovery`. Show its eligible revision and commit, obtain approval for that exact pair and pass them verbatim to `restore_migration_source_snapshot` with `confirmed: true`. An ineligible or changed snapshot is a refusal. Recovery does not approve, resume or retry; review any failed-job retry separately and never bypass an execution lock.
- For an enabled `RECHECK_SQL_SYNTAX` gate action, first have the user push the fixes. Explain that rechecking adopts the latest source commit and replaces the prepared plan, obtain explicit approval, then call `recheck_migration_gate` with that action and `confirmed: true`. Poll the overview and review the new discovery report before requesting separate execution approval. Never route this action through `confirm_migration`.

## Source version and shared backend operations

- To re-prepare from another template version, use `preview_migration_source_update` first. Present the exact returned template and full commit and explain that the prior plan approval is invalidated. Apply with `update_migration_source` only after approval of that pair. Review the new discovery report and obtain separate execution approval; never bypass eligibility or locks.
- `get_backend_workflows` can inspect a migration's existing backend. Show every shared stage, including production, before proposing an available dispatcher action. Match environment, project and observed flags exactly; preserve unknown outcomes and never retry automatically. Its `schedules` field shows migrated cron jobs staged inactive; at cutover `ACTIVATE_SCHEDULES` switches them on (see the migration workflow reference).
- Authentication for a frontend hosted elsewhere uses `get_external_auth_domain` / `set_external_auth_domain` on its connected project. Confirm the exact inspected backend and public origin. This does not switch hosting or prove login/email-link flows work.

## What Staticbot support covers

Before drafting a request to Staticbot support for the user, check it against the scope instead of forwarding it as written:

- Supported Migration (one migration) works from a run: failed jobs, the preview, the handoff. Help the user run first, with a test migration into an empty target that stops at each review, and bring questions about what that run did.
- Guarantees or documentation before a run (exact outcomes, safeguard procedures, generated files, delivery dates), security, permission or tenant-isolation reviews of the app, app-specific test suites, changes to the app's own logic, project plans with owners and dates, itemized quotes, and working within the user's change-control process are Enterprise scope, priced per project. Point the user to the Enterprise migration section of Staticbot's pricing page and do not present these as Supported Migration requests.
- Full scope: the Supported Migration scope section of Staticbot's pricing page.
