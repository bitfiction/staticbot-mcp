# ChatGPT remote submission

## Version 1.8.8 resubmission draft

Run `npm run pack:chatgpt` to create `artifacts/chatgpt/staticbot-1.8.8.zip`. It uses the
existing `staticbot` identity and OAuth client, the 512 × 512 icon, four public listing links,
eight skills, five positive and three negative cases, and release notes. The listing describes
deployment, publishing, data writes and deletion, access changes, and costs. The hosted
connection uses OAuth. The optional direct REST API skill requires a local shell and API key.

The local suite matches all 142 tool definitions and their annotations against the review
inventory. On 2026-12-09 the public listing pages, hosted health and readiness, MCP bearer
challenge, advertised OAuth metadata, and the draft's domain proof passed preflight. The OpenAI
client reached the expected sign-in gate with the configured callback, full scopes, and S256.
The portal's discovery returned the same 142 tool names. The eight ChatGPT cases still need a
rehearsal with the reviewer account.

Use the dedicated reviewer account and demo workspace. Record the template list, the selected
deployment and its DNS status, the migration report and approval status, then the preview
inspection and separately confirmed build. Show the returned preview URL and verification
evidence. Include the website analysis and the unsupported domain-purchase example. The local
rehearsal file has the full walkthrough. Verify playback from a signed-out browser before
adding the recording URL under `review.demo_recording_url` or in Review details.

The publisher confirmed uploading version `1.8.8` on 2026-12-09 to the
[BITFICTION submission](https://platform.openai.com/plugins/manage/plugin_asdk_app_6ae3b22b73dc8191b2830ef4b1770d7d).
The portal check before upload showed an authorized MCP connection and verified domain. It also
showed a missing walkthrough video and a non-blocking privacy policy assessment notice. The
first rescan discovered the tool inventory, then reported **Scan could not finish**. A retry was
running at handoff. Confirm the review information, latest scan result, and case rehearsal for
the uploaded version. The ZIP leaves country targeting and commerce selections to the saved
submission.

## Public and private material

Keep shared setup instructions and the remote MCP configuration in this tracked directory.
Store local reviewer rehearsal notes, account identifiers, fixture inventories and recording
preparation under `submission/private/`, which Git ignores. The local rehearsal is
`submission/private/reviewer-rehearsal.md`; it is not distributed in the plugin ZIP.
Reviewer passwords, tokens and credentials belong only in the portal's secure reviewer-access
fields, never in the repository or public archive. Ignoring a file does not remove older commits.

## Review-case update — 2026-12-05

The draft keeps five positive and three negative cases. Migration status inspection now reviews
the selected discovery report and its actual approval state without authorizing execution. The
paused-sync filter example is replaced by a dedicated connected-project preview build after
inspection and a separate confirmation; production, the backend, DNS and automatic updates
remain outside that request. Generic create_stack with AUTO_GENERATED assigns a hostname to
a normal hosting stack; it does not select the dedicated preview lifecycle and can hit the
duplicate-template-family guard. The case uses build_connected_project_preview instead. Template discovery, deployment/DNS inspection and website
analysis remain covered. Negative cases are unchanged; paused sync is still supported.

The builder and submission validator accept comma-separated tool names for multi-step cases.
Expectations describe conditional target selection, honest pending/error outcomes and separate
approval for migration writes or additional spending. The rehearsal script follows these cases. Reviewer setup must supply exact project, deployment
and migration IDs in the conversation; dashboard selection is not implicit MCP context.
Local package checks do not establish reviewer OAuth, native ChatGPT/Claude workflow execution,
fixture readiness or a completed demo recording. Earlier verification below is historical.

## Earlier verification — 2026-11-13

The production audit before the project-launch implementation found 139 V1 operations and hosted
MCP `1.8.44-prod` at committed main `c20eb35`, with 121 tools covering 131 routes and eight deliberate
exclusions. Local source now has 141 V1 operations and 123 MCP tools covering 133 routes after adding
the confirmed connected-project launch flow. It needs a backend release followed by MCP through
`release.sh`, then a fresh portal scan. Full MCP tests and 744 backend launch regression tests pass.
The pre-implementation checks of public health/readiness, exact domain-proof bytes,
advertised OAuth resource/issuer metadata and unauthenticated 401 protection pass. The portal's full
requested scopes reach `login_required` in an unauthenticated `prompt=none` probe.

These checks do not verify reviewer login, token exchange, portal tool discovery, sample projects,
real workflow runs or the demo video. Account/portal observations below were recorded in October;
recheck them before submission. npm still publishes `1.8.2`; local package version is `1.8.3`.
See `CAPABILITY-PARITY.md` for the deployed versions and remaining dashboard capabilities.

## Draft preparation and earlier portal checks

The 2026-11-20 package uses version `1.8.4` for the listing update. The corrected
tool annotations are served by MCP and appear after a release through
`release.sh` and a portal rescan.

Run `npm run pack:chatgpt` to generate `artifacts/chatgpt/staticbot-<version>.zip`.
The builder uses the current listing and version from `.codex-plugin/plugin.json`,
converts the draft review cases from `chatgpt-app-submission.json`, and includes
the Staticbot icon, tracked skill files and the license. It changes the submission category to the
portal's `Developer Tools` title. The local stdio configuration stays in `.mcp.json`.
The [historical draft](https://platform.openai.com/plugins/manage/plugin_asdk_app_6ae3b22b73dc8191b2830ef4b1770d7d)
accepted this portable package on 2026-10-29, including the remote OAuth settings
and seven skills. Upload subsequent versions to this draft using internal name
`staticbot`. The old legacy draft rejected both a changed internal name and the
MCP URL while showing its original endpoint as unavailable. A separate fresh
draft was created with the owner's explicit approval; the old draft remains intact.

`submission/mcp.json` declares the hosted HTTPS server and the existing public
`staticbot-openai` OAuth client. Read and write scopes are requested because the
plugin exposes both inspection and explicitly confirmed operations. PKCE S256 is
enforced by the registered client. No client secret, API key, account password,
reviewer credentials or access token belongs in this package.

Upload the ZIP as a new version of the current Staticbot draft. Then inspect the
saved MCP URL and authentication settings before connecting. The authoritative
redirect URI and domain-verification token come from that connection flow. The
registered production redirect currently is
`https://chatgpt.com/connector_platform_oauth_redirect`; register any different
portal callback exactly, without wildcards. Serve the portal's exact challenge
token at its displayed origin-root `/.well-known/openai-apps-challenge` URL.
`domain-verification.json` retains the current draft's public proof. The hosted
server supports `OPENAI_APPS_CHALLENGE_TOKEN`. This file is not included in the ZIP.
The infrastructure repository wires the matching optional
`mcp_openai_apps_challenge_token` variable from the ignored production tfvars.
On 2026-10-29, `release.sh prepare`, `release.sh build` and `release.sh deploy`
released `staticbot-mcp:1.8.38-prod` from MCP commit `738f987`. The running pod's
image digest matches the built image, health/readiness return 200, and the public
challenge returns the exact token as plain text with `Cache-Control: no-store`.
The current draft now visibly shows **Domain verified**. OAuth discovery exposes
the expected issuer/resource/scopes, and unauthenticated MCP requests return 401.
On 2026-10-30, the owner approved starting Connect. The real portal OAuth request
returned `invalid_scope`: it requests `openid email offline_access staticbot:read
staticbot:write`, but the registered client omitted optional `offline_access`.
Unauthenticated scope probes isolate that permission: the same request without it
reaches `login_required`, while adding it returns `invalid_scope` before login.
After the owner's explicit approval, `release.sh mcp-oauth-scopes --apply` attached
only optional `offline_access` to the existing production client and verified
readback. The inspected client security settings, defaults and other scope bindings
are unchanged. The canonical definition and dev/qa/prod fresh-realm imports contain
the same optional scope. All 43 isolated release/OAuth helper tests pass.
The full unauthenticated authorization probe now reaches `login_required`, and the
real portal retry visibly opens Staticbot's sign-in page with the expected client,
redirect, resource, scopes and S256 challenge. The owner completed login/consent
using the main testing account, which is not the reviewer account and must not be
provided as reviewer credentials. Token exchange then returned 400. Keycloak's
matching event says `Offline tokens not allowed for the user or client`; read-only
checks confirm the scope has the required role mapping, while this testing account
lacks the standard realm `offline_access` role. A targeted `release.sh mcp-oauth-user`
plan/apply command is prepared, but the owner chose a separate reviewer account.
The main testing account's roles remain unchanged.

On 2026-10-31, read-only checks found exactly one dedicated reviewer account. It is
enabled, has effective `offline_access`, has a password
credential, has no pending required actions, and has no OTP credential configured.
Its email is not marked verified; complete verification before reviewer handover.
The owner is preparing the account's demo workspace and projects. Current draft
cases need available templates, a deployment with inspectable status/DNS information,
a migration with inspectable status/next action, and a connected demo project in
`PAUSED` sync mode. The website-scan case uses a public URL. Public health/readiness,
the exact domain proof, OAuth discovery, unauthenticated 401 protection and full
requested-scope acceptance were rechecked successfully. These checks do not establish
successful reviewer login, token exchange, tool discovery or workflow execution;
the completed portal OAuth connection and tool scan remain unverified.

The archive includes the support URL, listing icon, draft cases and release notes.
Review cases still need real account fixtures and workflow runs, and reviewers
need an accessible demo recording URL. At the 2026-10-29 release check, V1
contained 128 operations and hosted MCP contained 112 tools; the latest inventory is
recorded above. Their authenticated reviewer workflows still need verification.
At the earlier portal inspection, all seven skill checks had passed; support URL,
icon and review information were blocking findings. This audit did not recheck the
portal's current findings.
Credentials and reviewer access instructions go in the portal's secure form.

References: [packaging and OAuth configuration](https://developers.openai.com/plugins/build/plugins),
[submission and verification](https://developers.openai.com/plugins/deploy/submission).
