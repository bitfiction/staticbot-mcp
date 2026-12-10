# Migration Workflow

The live Staticbot tool schemas and `pendingAction` response are authoritative.

## Prepare

1. Call `get_account_status` and follow its `pendingAction`. Stop on `CONNECT_SOURCE_CONTROL` / `CONNECT_DATABASE`; on `CHOOSE_PATH`, confirm the user wants a migration rather than hosting before continuing.
2. Identify the source type: `LOVABLE_SUPABASE`, `BOLT_SUPABASE`, `FIREBASE`, `BASE44_SUPABASE`, or `BASE44_NATIVE`. `FIREBASE` cannot be created through MCP tools — it needs a Google service-account private key, which no tool accepts. Hand the user the Firebase migration page of the Staticbot dashboard (the address `create_migration` returns for `FIREBASE`) and stop; never ask for the key in the conversation. Every other source type proceeds normally.
3. Call `list_integration_instances`. Use returned GitHub, Supabase, and Base44 instance IDs; do not invent identifiers.
4. Call `list_source_repositories` with no arguments — it covers every connected GitHub and GitLab account — and match the current client/project context against `fullName` or `webUrl`. Private repositories are supported. Use one unambiguous match without asking; when several candidates are plausible, present them with their `sourceLabel` (the account each is hosted in), since the same name in two accounts is two different repositories. If there are no sources, send the user to the Integrations page of the Staticbot dashboard (the `url` of `get_account_status`'s `CONNECT_SOURCE_CONTROL` action), then retry. Never claim a public repository is required.
5. Staticbot discovers Supabase source project metadata from the repository/template. For customer-owned native Supabase, explicitly select its Supabase integration as `sourceIntegrationInstanceId`; check its projects with `list_supabase_projects` using that source instance. The target `supabaseIntegrationInstanceId` is a separate selection. The same integration may own both projects, or different integrations may own them, but the projects must differ. Lovable Cloud has no source Management API connection: omit the source selector and never use the target integration for source discovery. Never ask the user for source or target API keys. For a `BASE44_SUPABASE` repo containing placeholders, pass the app's Base44 address as `sourceDeployedUrl`; the keys remain server-side.
6. Ask whether the target is `SUPABASE_CLOUD` or `SUPABASE_SELF_HOSTED`. For cloud, call `list_supabase_projects`. The user may select an existing healthy project or create a customer-owned target: call `list_supabase_organizations` and `list_supabase_regions`, present the exact name/organization/region, obtain explicit confirmation, then call `create_supabase_project`. Poll `get_supabase_project_status` until `healthy=true`; slow provisioning or a failed poll must never cause a second project to be created. Staticbot rejects a discovered source that matches the selected target before migration writes begin.
7. Use `list_templates`/`get_template`, or `create_template` so Staticbot analyzes the resolved repository — pass the repository's `integrationInstanceId` as `sourceControlIntegrationInstanceId` when it came from `list_source_repositories`.

## Run

Use `get_migration_overview` for routine status polling, respecting `pollAfterMs` (0 means stop). Compare `version` to avoid repeatedly loading full details. The overview keeps preview status independent and exposes saved report metadata, not a fresh approval candidate. When status/version changes or attention is required, call `get_migration` and the relevant detailed jobs/report tools before explaining or resolving any gate. These full tools remain available.

Before routing any action, check `executionCompatibility.locked`. If true, show its message or `blockedReason`, stop mutations and execution polling, and propose a new migration with fresh discovery and a clean target after previous writes. Do not bypass execution/helper version pins. A null `pendingAction` on a locked, old `IN_PROGRESS` run is not a reason to keep polling. Reports and history remain readable.

Before approval, inspect the report's `sourceInspection.supported`, `available`, `inProgress` and `reason`. If in progress, poll; if unavailable, explain the reason. When available, separately authorize committing and deploying a helper in the source repository/account, then call `inspect_migration_source` with `authorizeHelperDeployment: true`. Poll its jobs and fetch the refreshed report before asking for plan approval. Source inspection is not approval to write to the target.

1. Call `create_migration` only after the required source, target, integrations, and template are known. For `BASE44_NATIVE`, choose the template first, then call `list_base44_apps` with the Base44 connection and that `templateId`. When it returns `suggestedAppId`, present that app with `suggestionReason`; the user still confirms the app. Never guess between several apps.
2. Migrations created here default to `gatingLevel: GUARDED` (stop at every choice and before every phase). Pass `STREAMLINED` to `create_migration`, or call `set_migration_gating_level`, only when the user explicitly asks for fewer stops. Poll `get_migration_overview` until discovery pauses, then read `get_migration` for the next-action context. Fetch `get_migration_discovery_report` and `get_migration_jobs`, present the report including unknown coverage and approval blockers, and wait for explicit approval. Send its exact `revisionId` as `approvedRevisionId` to `confirm_migration`; on a stale-plan 409, review the fresh report and obtain approval again.
3. Route every non-null `pendingAction` to the matching tool and use the IDs/options it returns:
   - `REVIEW_TARGET_CONFLICTS` → call `get_clean_target_plan` and present its live rows and `confirmationProjectRef` (the migration's own `targetConflictReport` is a discovery-time snapshot); call `clean_migration_target` only after exact-scope/project confirmation, or call `confirm_migration` only after the user explicitly declines cleanup
   - `WAIT_FOR_TARGET_CLEANUP` → poll `get_migration_overview`; re-read `get_migration` after a change and do not resolve another gate yet
   - `RETRY_TARGET_CLEANUP` → explain the failure and use `retry_migration_job`; never skip a cleanup prerequisite
   - `CHOOSE_MIGRATION_STRATEGY` → present `preFlightGate.actions` and consequences, then call `confirm_migration` with the user's exact `gateChoice`. A `RECHECK_*` action (e.g. `RECHECK_EXPORT` on `REPLAY_DATA_DEPENDENCY`, after the user has created a Lovable Cloud Data export) is not a gate choice: call `recheck_migration_gate`, then poll
   - `FIX_SOURCE_PAIRING` → the repository's code and the chosen Base44 app don't belong together: `preFlightGate.triggeringSignals` lists the entities the code uses and the ones the app has. Nothing was copied, and `confirm_migration` refuses everything except the card's one action. Show the signals, ask the user whether the repository or the app is wrong, and offer to create a new migration with the matching pair (`list_base44_apps` with the `templateId` suggests the app). Only if the user says they belong together and confirms the action's `acknowledgement`, call `confirm_migration` with `gateChoice` `USE_REPOSITORY_ANYWAY`; never on your own judgment
   - `CONFIRM` → confirming **starts** the migration (tables and data are written to the target). Present the plan and call `confirm_migration` only after the user approves starting — even right after they answered `CHOOSE_MIGRATION_STRATEGY`. At every gating level, including STREAMLINED, that answer only builds the plan; it is not approval to start, so never chain the two calls
   - `REVIEW_PHASE` → the migration stopped before a phase (GUARDED). Show the job's `title`, `body` and `job_summary`, and call `complete_migration_job` only when the user says to continue
   - `REVIEW_DATA_ACCESS` → some Base44 entities have no access rules (GUARDED). Show the job's `entities` (flag `looks_sensitive`) and `options`, ask who may read and change them, and pass the answer as `accessDefault` / `accessOverrides` to `complete_migration_job`. Never choose for the user
   - `RESUME` → the migration is paused and waiting on a person; say what it is waiting for and call `resume_migration` only after the user agrees
   - `RESOLVE_TARGET_CAPACITY` → the target database ran out of room mid-import (`preFlightGate.targetCapacity`: SQLSTATE, plan, size, the stopped job and how far it got). Show the user `targetCapacity.remediation` (upgrade a Free plan; expand the disk on Database Settings or with the listed Supabase Management API call; disable a Pro spend cap) — these are billing changes on the customer's Supabase account, so carry them out only with their explicit agreement, using their own Supabase access. Then call `recheck_migration_gate`; the stopped job continues after its last imported row once the target accepts writes. Send `PROCEED_ANYWAY` to `confirm_migration` only if the user agrees to continue without the remaining rows. Never `retry_migration_job` it directly. If the project cannot be enlarged, the way out is a new migration into a larger project (`preFlightGate.links.freshMigration`)
   - `RETRY_OR_SKIP` → inspect jobs, then `retry_migration_job` or confirmed `skip_migration_job`
   - `PROVIDE_BASE44_SECRETS` / `PROVIDE_SECRETS` → **no tool; the user resolves this in a browser.** The step takes the values of the customer's own third-party credentials, which cannot travel as tool arguments. `pendingAction.endpoint` is null; give the user `pendingAction.url` (it opens the migration's App secrets tab) and show `pendingAction.detail` verbatim, then keep polling `get_migration_overview` and re-read `get_migration` after a change — saving in that tab continues the migration. Never ask for the secret values in the conversation, and do not accept them if the user offers them anyway — no tool takes them and the API refuses them over an MCP connection. `get_app_secrets` says which are still missing and what each is for. `PROVIDE_SECRETS` (Lovable/Supabase sources) blocks nothing, so the migration keeps going meanwhile
   - `COMPLETE_MANUAL_JOB` on a provide-secrets step → every secret already has a value; `complete_migration_job` continues it without sending any
   - `RESOLVE_SCHEMA_GAP` → `resolve_schema_gap`
   - `CHOOSE_DATA_IMPORT_METHOD` → `choose_data_import_method`
   - `CHOOSE_BACKEND_SWITCHOVER` → `choose_backend_switchover`
   - `CHOOSE_FRONTEND_DEPLOY` → `choose_frontend_deploy`
   - `COMPLETE_MANUAL_JOB` → for `MANUAL_SYNC_LOVABLE` / `MANUAL_SYNC_BASE44`, give the user the deploy instruction from the job, then poll `get_migration_overview` and re-read `get_migration` after a change: Staticbot completes the step by itself once the export function answers. `validate_function_url` checks immediately and completes the step when reachable (`completed: true` means done — do not also call `complete_migration_job`). For other manual jobs → `complete_migration_job`
   - A step or gate that turns out to be already completed (the call returns ok or "already chosen") is success: re-fetch the migration and follow the new `pendingAction`
4. Use `create_migration_preview` when the user wants verification before switchover. A completed migration can still have an in-progress preview deployment; monitor both when preview readiness is part of the requested outcome.

Target cleanup is available only before execution starts and only for Supabase Cloud targets. `DATABASE` deletes target database objects, migration history, and authentication data; `STORAGE` deletes every bucket and stored file; `PROJECT` performs both. Copy `targetConflictReport.confirmationProjectRef` exactly into the destructive call.

Treat package links and passwords as secrets. Fetch a package only when requested.

## Restoring the approved source snapshot

When a paused migration reports missing source-snapshot metadata, call
`get_migration_source_recovery`. If eligible, show the exact `revisionId` and `commitSha` and obtain
explicit approval for that pair. Call `restore_migration_source_snapshot` with those values and
`confirmed: true`. Credentials are resolved by the backend; do not ask for a token. A refusal or
changed snapshot requires fresh inspection, never a substituted commit. This restores only the
original snapshot identity: it does not re-prepare, approve, resume or retry work. Inspect any failed
step and obtain separate retry authorization. An execution lock remains a stop.

For `RECHECK_SQL_SYNTAX`, push source SQL fixes first. Explain that the action takes the latest
source commit, reruns discovery and replaces the prepared plan. After explicit approval, call
`recheck_migration_gate` with `action: "RECHECK_SQL_SYNTAX"` and `confirmed: true`. Poll the overview,
inspect the detailed gate and new discovery report, and request separate approval before target
writes. A 409 may mean no new commit or a changed gate; never fall back to confirm/resume/retry.

For `RECHECK_DYNAMIC_SITE` (a Dynamic Website gate: the app isn't eligible yet, or the workspace needs a
plan), have the user change their app or upgrade/free a site slot first, then call
`recheck_migration_gate` with that action. Discovery reruns and a fresh gate replaces the old one;
nothing is created and the plan is not confirmed. Present the new gate before any choice.

## Retained evidence and handoff

- `list_migration_discovery_revisions` lists saved reports newest first; use the oldest returned `revisionNumber` as the exclusive `beforeRevision` cursor (page size 1–100, default 25). `get_migration_discovery_revision` reads one by `revisionId`. A missing historical report remains unknown. Historical approval is evidence, not permission to approve a replacement plan.
- `get_migration_execution_revisions` and `get_migration_job_history` connect retained attempts and payload amendments to execution revisions. Use the oldest returned `payloadVersion` as the exclusive `beforeVersion` cursor for job history. These reads never retry jobs.
- `get_migration_handoff_report` returns Markdown with gaps, manual actions, AI remediation prompts, names-only secrets, preview and current execution evidence. Optional `revisionId` selects discovery evidence; execution remains current, not a historical snapshot. Share this checklist with the customer.
- Migrated schedules are staged inactive. At cutover the customer reviews and runs the report's exact guarded activation SQL in the target SQL editor; source-disabled schedules stay inactive. Rewritten functions may require activation SQL even without active schedules. Staging errors can withhold SQL: fix the errors and fetch the report again before activation. Never invent SQL, blindly enable schedules, or imply a report read activates them.
