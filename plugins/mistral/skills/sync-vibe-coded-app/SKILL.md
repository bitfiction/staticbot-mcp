---
name: sync-vibe-coded-app
description: Keep a migrated Base44, Lovable, Bolt, Firebase, or Supabase application synchronized with customer-owned infrastructure using Staticbot Continuous Sync. Use when the user keeps editing in the original builder or Git repository and wants changes reviewed and applied to independent Supabase and frontend hosting.
---

# Sync a Vibe-Coded App

Use Staticbot MCP tools when available.
<!-- claude-plugin: omit -->
If they are unavailable and the `staticbot` direct API skill is installed, read it before using its REST helper.
<!-- claude-plugin: end -->
Otherwise ask the user to connect Staticbot.

Read [references/sync-workflow.md](references/sync-workflow.md) for the tool sequence.

- Inspect the connected project, current sync mode, webhook state, last synced version, and recent runs before triggering or changing anything.
- A request to review sync changes does not authorize applying them. Trigger a new run only when requested.
- Use repository versions returned by Staticbot; do not infer commits or claim a diff was applied before the run completes.
- For replay merge conflicts, call `get_sync_merge_conflict` for the shared resolution prompt. Offer `resolve_sync_merge_with_ai` (one credit on success) first, or help with the prompt and repository tools for free. After a reviewed fix is merged, `recheck_sync_merge_conflict` checks it without credits. Get approval before mutations.
- If `get_sync_run` returns `nativeReview`, show the file, version and message. Verify Supabase history with the user. Only after explicit approval to resume pending work, call `recheck_native_migration` with that review’s job ID and poll the run. Never approve or skip this hold.
- When a run is `PAUSED_FOR_REVIEW` for destructive SQL, fetch its jobs and present the destructive SQL/diff inventory. Ask whether to apply or skip destructive operations before `confirm_sync_run`.
- Inspect failures before retrying. Explain exactly what would be skipped and obtain explicit confirmation before `skip_sync_run`.
- Confirm the requested mode before `set_connected_project_sync_mode`; `AUTOMATIC`, `MANUAL`, `PAUSED`, and `ARCHIVED` have materially different behavior.
- Distinguish Continuous Sync (`trigger_sync`) from merging the migration preview onto the live mirror (`sync_connected_project_to_live`). Inspect `get_connected_project_operations` and branch previews before preview/live changes; explain the exact target and obtain explicit approval. Forward inspected branch names, and inspect/ask again on changed-target 409.
- Use `build_connected_project_preview` for an approved preview rebuild. `switch_connected_project_live_branch` cuts the cord: it stops mirror maintenance and can redeploy the live site from the builder branch. It is optional: launching and developing on the mirror branch is the recommended path. Explain that consequence before confirmation and preserve a partial switch/redeploy failure. Set `repositoryTakeoverAcknowledged` only after the user confirms the repository is completely disconnected from the AI builder and the migrated changes are merged. A still-connected builder can push over the migration and break the hosted app.
- Before webhook setup/reset/disable, inspect the shared repository scope and show affected projects/templates. Confirm that scope and forward its exact repository configuration ID. Secrets remain server-side; best-effort upstream deletion is not verified deletion.
- Frontend changes deploy to the target already selected by Staticbot from repository analysis and project configuration. Do not replace it with an agent-chosen AWS or Cloudflare target.
- App secrets: `get_app_secrets` with `connectedProjectId` lists, per environment, the secrets the app uses and which still need a value — names and states, never values. The user enters values on the project page (`browserUrl`); never ask for them in chat. A sync does not yet detect a secret that a synced change starts using: if a change reads a new environment variable, tell the user it must be added in Staticbot before that feature works. For a per-user account connection (Google, Dropbox) in state READY_TO_TEST, `test_connection_credentials` asks the provider whether it accepts the saved OAuth client; send the user to `browserUrl` to fix a REJECTED or MISSING answer.

Poll at a moderate interval and stop at terminal status or a review gate. Finish with source/target versions, applied and skipped changes, frontend status/URL, and manual follow-up.

## Shared backend and feature previews

- Inspect `get_backend_workflows` for the connected project before proposing dispatcher controls. Show all shared stages and live scope, exact environment/project and observed flags. Use only an available action with explicit approval; an UNVERIFIED outcome is not a reason to retry automatically.
- For a tracked feature branch, inspect preview settings and branch rows. Show `lastCommitSha` and `build.hint`, including any removed preview. Copy them exactly to `build_feature_branch_preview`; refresh and ask again on 409. Changing automatic previews needs approval of the exact on/off setting and its plan limits.
- Use `trigger_sync` with `redeployAllFunctions=true` only after explaining the full replacement of unchanged functions and receiving explicit approval; pass `confirmed=true` only then.
- For an externally hosted frontend, inspect `get_external_auth_domain`, confirm the exact backend and user-supplied public origin, then call `set_external_auth_domain`. UPDATED is configuration evidence only; test real login/reset/magic-link flows separately.
