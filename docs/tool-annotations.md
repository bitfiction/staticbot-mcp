# Tool annotations

Every tool declares a `title`, `readOnlyHint`, `destructiveHint` and `openWorldHint`. OpenAI's plugin
review requires the three hints as explicit booleans; Claude's connector directory requires a title plus
`readOnlyHint` or `destructiveHint`. A client uses the hints to decide how much confirmation a call needs.
`registerApiTool` takes all four as `StaticbotToolAnnotations`, so a tool without them does not compile,
and it publishes the title both as the descriptor's top-level `title` and inside `annotations`. Titles
are short sentence-case labels derived from the tool name ("Roll back website"); the smoke test fails
on a missing, duplicated or mismatched title.

149 tools: **73 read-only**, **42 destructive**, **63 that can change public or external state**.
(Counts are measured from the built server, not maintained by hand — see "Keeping this honest" below.)

## How each is decided

- **`readOnlyHint: true`** — the tool strictly fetches, lists or retrieves and changes nothing.
  `recheck_dns_verification` and `validate_function_url` look read-only but are not: rechecking
  updates stored verification state, and validating a reachable export function completes the
  migration's sync step (since 2026-09-15), so both are marked `false`.
- **`destructiveHint: true`** — the outcome cannot be undone by calling another tool. Creating things
  is not destructive; replacing or discarding is.
- **`openWorldHint: true`** — the call changes state the public can see: what a website serves, or
  records in a live DNS zone, or can advance work that changes an external system. Listing projects
  from an integration does not count; the hint is about writing.

Deliberately **not** destructive, and worth knowing why:

- `retry_migration_job` / `retry_sync_run` re-run work that already failed.
- `resume_migration` releases queued work, but the migration can be paused again.
- `create_deployment` prepares a deployment; `start_deployment` is what publishes.
- `list_aws_hosting_targets` only reads which AWS accounts may host the stack. The selected value is
  applied later by `create_deployment`, which carries its own hints.
- `list_cloudflare_hosting_targets` / `preflight_cloudflare_hosting` only read which Cloudflare
  accounts may host an app and whether a hostname is usable. `preflight` is named like an action but
  takes none — it resolves a zone and reports collisions, and never creates, deletes or takes over
  anything. Choosing an account is a decision the user makes in `create_stack` / `create_deployment`,
  which carry their own hints.
- `check_dns_records` / `get_worker_app_dns` only read: the first asks a domain's own nameservers whether
  a deployment's records are in place, the second reads a Workers custom hostname's records and status from
  Cloudflare without asking it to retry (that is `recheck_dns_verification`, which is not read-only). Neither
  writes a record, so `openWorldHint` stays false, like `preflight_cloudflare_hosting`.
- `list_domains` / `get_domain` only read what Staticbot already stored about the workspace's domains (the
  latest DNS check, the provider matched from it, the stacks using each domain). They run no DNS lookup and
  contact no provider, so both are read-only with `openWorldHint` false. A fresh check is the app's DNS audit,
  which these tools don't trigger.
- `get_account_status` only reads the caller's own account, organization, plan and connection state.
  It returns no secrets by construction — a connection is a boolean and a dashboard link.
- `list_source_repositories` only reads the public and private repositories already granted to the
  organization's Staticbot source-control integrations (GitHub, GitLab). It never returns an OAuth token
  or changes provider state. `list_github_repositories` is the deprecated GitHub-only alias for it and
  carries the same hints.
- `get_app_secrets` only reads which secrets a migrated app uses and whether each has a value — names
  and states, never a value. No tool writes secret values: the user enters them in the dashboard.
- `get_data_comparison` / `start_data_comparison` cover the counts-only Base44–Supabase comparison. The read
  returns stored counts only — the API's read path never finishes a running comparison — so it is read-only.
  Starting creates a run that reads Base44 and Supabase with the project's own credentials but changes no
  record and nothing public, so it is not read-only yet neither destructive nor open-world; a run can be
  replaced by a later comparison, and its only lasting effect is holding the project's other operations while
  it runs. Records never cross the API boundary; the dashboard link is where they are opened.
- `test_connection_credentials` is read-only and open-world: it asks Google's or Dropbox's token endpoint
  whether it recognises the OAuth client the user saved for one account connection, using a deliberately
  invalid authorization code. Nothing is saved or changed, it takes no credential value, and it returns only
  a status, a sentence and the dashboard link.

## Justifications for destructive tools

The submission form requires a justification naming what is irreversible and what safeguards exist.

The cutover read is side-effect free. `check_connected_project_cutover` records scans/checks and can
send configured workspace notifications, so it is not read-only and is open-world. The catch-up copy
is destructive and open-world because FULL_UPDATE can overwrite target rows. Conflict review is
destructive but not open-world: it advances Staticbot's watch window without changing the customer
database. Both require explicit approval of an inspected state snapshot, rechecked under locks.

| Tool | Irreversible outcome | Safeguard |
|---|---|---|
| `push_dns_to_cloudflare` | Writes records into the customer's live Cloudflare zone and can overwrite existing ones. A wrong record takes the domain offline until corrected. | Pushes only deployment-owned records, never nameservers or mail records; reports every per-record result. Requires an exact `domainId` from an `OFFER_CLOUDFLARE_PUSH` item. |
| `rollback_website` | Replaces what is publicly served with an earlier version; the replaced version is only recoverable by rolling forward again. | Requires an exact version from `list_rollback_versions`; the tool description requires confirmation. |
| `redeploy_website` | Replaces the publicly served website build and may pull a newer version first. | The deployment ID and optional latest-version choice bound the operation. |
| `confirm_migration` | Starts the migration proper — applies schema and imports data into the customer's target database. With a strategy `gateChoice` on a GUARDED migration it only records the choice and builds the plan. | Discovery results are presented for review first; this is the gate that turns a plan into writes. The description forbids chaining a strategy answer into a start, and the API's `CONFIRM` pendingAction carries a `detail` telling the agent to ask again. |
| `clean_migration_target` | Permanently deletes target database/authentication data, Storage buckets and files, or both. | Requires an exact scope and the target project ref returned by `get_migration`; the tool description requires presenting consequences and obtaining explicit confirmation. |
| `skip_migration_job` | Marks a pipeline job completed without running it. A skipped job cannot be un-skipped and its work is never performed. | Staticbot explains the failure before an agent may skip; retry is the non-destructive alternative. |
| `complete_migration_job` | Irreversibly records a manual job as completed and lets dependent migration work proceed. For `MANUAL_REVIEW_DATA_ACCESS` it fixes who can read and change the listed tables. | The caller must use the exact READY job; review jobs must be relayed to the user, and the access options are restricted to the entities the job lists. Sync steps normally complete themselves once the export function answers, so the tool is rarely needed for them; an already-completed sync step returns ok. A provide-secrets step is continued without sending any value, and only once every secret has one (pendingAction `COMPLETE_MANUAL_JOB`). |
| `validate_function_url` | Completes the migration's sync step when the export function is reachable, letting the data import proceed. | Completion happens only after the deployed function answers an authenticated ping — the same condition under which Staticbot completes the step by itself. |
| `choose_data_import_method` | Commits the migration to an automated or manual import path that may write target data. | The tool description requires presenting both paths and obtaining the user's choice. |
| `choose_backend_switchover` | Commits a switchover strategy that can replace repository environment configuration or skip the change permanently. | The tool description requires presenting every strategy and obtaining the user's choice. |
| `choose_frontend_deploy` | Commits the migration to continuous sync, a Staticbot deployment, or a permanent skip. | The tool description requires presenting all deployment choices and obtaining the user's choice. |
| `confirm_sync_run` | Applies the sync run's SQL to the customer's database, which can drop or rewrite data. | Destructive statements are surfaced for review first; this tool is the approval step and must not be called before the user has seen them. |
| `skip_sync_run` | Marks a sync run handled without applying it; source and target diverge permanently. | The run's contents are inspectable via `get_sync_run_jobs` beforehand. |
| `resolve_schema_gap` | The `abort` action ends the migration permanently; `reprepare` replaces the unexecuted plan. | `reprepare` writes nothing to the target and needs a new plan approval; the user chooses, and the tool description requires asking first. |

## Keeping this honest

A new tool must be classified when it is added — the annotations are part of the contract a client
reasons about, not documentation. Verify what is actually served rather than what the source says:

```bash
npm run build && node -e "…listTools()…"   # see CONTRIBUTING.md
```

Getting these wrong hurts in both directions: too permissive risks review rejection and unconfirmed
destructive calls, too restrictive makes clients refuse to call safe tools.
