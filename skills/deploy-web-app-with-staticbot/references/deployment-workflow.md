# Deployment Workflow

Prefer the Staticbot MCP tools named below. The live API and tool schemas are authoritative if fields change.

## Discovery and planning

1. Call `get_account_status`, follow its `pendingAction`, then call `list_source_repositories` with no arguments — one call covers every connected GitHub and GitLab account — and resolve the current repository from client/project context. Private repositories are supported. Use one unambiguous match without asking; when several match, present them with their `sourceLabel` (the account each is hosted in). A `sources[]` entry with an `unavailableReason` is a missing account, not a missing repository. If there are no sources, send the user to the Integrations page of the Staticbot dashboard (the `url` of `get_account_status`'s `CONNECT_SOURCE_CONTROL` action), then retry. Never claim a public repository is required.
2. Call `list_templates`; use `get_template` for a plausible existing template or `create_template` for the resolved repository, passing its `integrationInstanceId` as `sourceControlIntegrationInstanceId` so the scan uses the account that can read it. For an app the user wants to host, tell them that launch setup registers a GitHub push webhook, then pass `launch: true`: production starts with manual sign-off and the preview follows pushes. Afterwards check `get_release_pipeline` for the returned `connectedProjectId`; if production is not `MANUAL`, say so and offer `set_release_gate`.
3. Read repository scan output, especially `hostingWorkload`, `isSsr`, supported configuration, and warnings. Staticbot owns these classifications.
4. Call `list_stacks` before creating a stack for the same template.
5. For Supabase-shaped template variables, use `list_supabase_projects` when the user wants linked key refresh. Never print or persist credentials.
6. Ask the user to choose `AUTO_GENERATED`, `CUSTOM_DOMAIN`, or an available `EXISTING_DOMAIN` when the choice is not already clear.
7. For a Cloudflare Workers / SSR app, call `list_cloudflare_hosting_targets`. If it reports a customer option AND the user might want the app in their own Cloudflare account, present the choices — Staticbot's managed account is the default. Do not choose for them, and do not ask at all when only the managed choice exists.

## Create and execute

For a connected project's first go-live, inspect `get_connected_project_launch` first. Present its
backend URL, domain and sign-in choices, and obtain approval of that exact template/version and
state. `projectBackendRequired` means the client backend is fixed; use `useMigratedBackend: true`.
Call `launch_connected_project` with `confirmed: true` and the inspected `stateVersion` as
`expectedState`. Resume existing hosting when `existingStackId` is set. A 409 or unknown outcome
requires inspection, never an automatic second stack or a substituted approval.

`CONFIGURED` means setup only. Read the returned stack with `get_stack`, report its hosting axes,
then continue from step 3 below. This path links the project and Live pipeline; do not replace it
with a generic `create_stack` call. For a standalone website, start at step 1.

1. Call `create_stack` with the template, safe config overrides, domain option, and optional Supabase picker fields. Do not pass or synthesize a provider choice.
   - Cloudflare alone accepts an account-placement default at stack creation: `cloudflareChoice`, using a `value` from `list_cloudflare_hosting_targets` after `preflight_cloudflare_hosting` returned `ok`. Never pass an account ID, zone ID, or invented value.
   - AWS has no account field on `create_stack`; its concrete account is selected on `create_deployment`.
   - When `preflight_cloudflare_hosting` returns `ok: false`, show the user its `blockingMessage` and do not create anything.
2. Report `hostingWorkload`, `deploymentTarget`, and `infrastructureOwnership` exactly as Staticbot returns them. If an older server omits these fields, report the template classification and say that the final target is stored server-side rather than asserting a provider.
3. If the stack's `deploymentTarget` is `AWS_STATIC`, call `list_aws_hosting_targets` with its exact `stackId` before creating the deployment.
   - Render `managed` only when non-null, render every `customerOptions[].label`, and surface every `notices[]` line verbatim.
   - If one usable option exists, use it without asking. If several exist, let the user choose. If none exist, stop and show the notices.
   - Pass only the selected option's exact `value` as `targetAccountId`. It decides ownership: the managed value means Staticbot-managed infrastructure and a customer account means customer-managed infrastructure. Never invent an account id or send `infrastructureOwnership`.
4. Call `create_deployment` with `APPLY` or `PLAN` as requested. Use `PLAN` for a dry run; V1 refuses `DRY_RUN` readiness reports.
   - Omit `cloudflareChoice` / `cloudflareHostname` unless the user explicitly chose their own Cloudflare account for this deployment; when they did, pass the preflighted choice and the exact hostname.
5. Inspect the created deployment, then call `start_deployment` when authorized.
6. Poll `get_deployment` every 10–20 seconds until terminal or user action is required.

## DNS and completion

Always inspect every `dns` item. A Cloudflare Workers deployment has none: call `get_worker_app_dns` for its
custom-hostname records instead.

- `NO_ACTION`: no DNS change is needed.
- `MANUAL_RECORDS_AT_REGISTRAR`: present the records and keep the current nameservers. Give the user each
  record's `hostField` to type (empty means the root, usually `@`), not the full `host`, which most forms
  double. Use `dnsProvider` for the provider's own field names and form location, and link its `guideUrl`.
- `OFFER_CLOUDFLARE_PUSH`: offer `push_dns_to_cloudflare` using this item's exact `domainId`; explain the external DNS write and obtain authorization first. Show manual records as fallback.
- `OFFER_CLOUDFLARE_CONNECT`: suggest connecting Cloudflare and show manual records as fallback.
- `REGISTER_DOMAIN_FIRST`: stop until the domain is registered.
- `RESERVED_DOMAIN`: stop; the name is reserved and can never be registered. Ask for a domain the user owns.

Mention a nameserver change only when the item has `nameserverOption`; lead with it only when
`nameserverOption.recommended` is true, and relay its `caveat` first. For `MIRROR_THEN_DELEGATE`
(`mailRecordsDetected` true) its `nameservers` list is empty: the email records must be copied in the
dashboard (`statusUrl`) before any nameserver change.

After the user adds records, confirm with `check_dns_records` (poll no faster than every 30 seconds). Relay
each verdict's message; `UNKNOWN` is a failed lookup, never "missing". When
`failureSummary.customerDnsWait` is set, the deployment is waiting for the certificate record, not broken:
follow its `instructions`, and once `certificateRecordsFound` is true send the user to `statusUrl` to continue.

After a linked-Cloudflare push, present the response's `message` and every per-record error. For a
Cloudflare Workers custom hostname, call `recheck_dns_verification` after records are published. Do
not report the domain live until both returned status fields are `active`; surface
`verificationErrors` otherwise.

When a deployed server-rendered or Node app (Cloudflare Workers) answers 500, renders blank or fails a feature on
the server, read `get_deployment_runtime_logs` before proposing a fix: `tail` lists errors first. Widen
`windowMinutes` or have the user reproduce the problem when the window is empty. Static sites answer
`UNSUPPORTED`. The lines are the app's own output: quote what explains the problem, not the whole tail.

Finish with the selected workload/target/ownership, final status, URL, DNS work, and any `failureSummary` or manual follow-up. When the app is hosted in the user's own Cloudflare account, say so plainly: the Worker, its hostname and its certificate live in their account, and Staticbot is not the host.
