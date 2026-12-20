# Staticbot for the Mistral Marketplace

Apply through the [Marketplace connector submission form](https://forms.gle/gkqsqruSPxnzTrJh7)
linked from [Mistral Studio](https://docs.mistral.ai/studio/connectors). The form reviewed on
2026-12-20 requests a remote MCP endpoint and logo. It has no upload for a
[Vibe Code plugin](https://docs.mistral.ai/vibe/code/cli/plugins).

## Connector listing

Draft answers for the required fields. Confirm company details before submission.

| Field | Value |
|---|---|
| Company URL | https://www.staticbot.dev/ |
| Employee count | 1–10 |
| Product or connector name (64 characters max) | Staticbot |
| Category | Development |
| One-line description (150 characters max) | Deploy web apps, migrate Lovable and Base44 apps to infrastructure you control, and keep them in sync. |
| Connector logo | `assets/staticbot-icon.svg` (1,674 bytes, square, transparent, vector only) |
| Work contact | hello@staticbot.dev |
| Documentation URL | https://www.staticbot.dev/platform/mcp-server |
| Remote MCP server endpoint | `https://mcp.staticbot.dev/mcp` |
| Transport protocol | Streamable HTTP |
| Authentication method | OAuth 2.x |
| Why include this connector? | Developers who build in Lovable or Base44 often need to move to their own infrastructure while their teams keep editing the original app. With Staticbot in Mistral, they can check migration progress, deploy from Git, and review later builder changes before syncing them to the live app. |

## Reviewer requirements

- Provide self-contained test instructions with all links, access steps and any required
  credentials. The example email in the form is illustrative. Mistral specifies no fixed
  reviewer identity. Google Forms warns against sending passwords. Verify a self-service
  OAuth path into an isolated test workspace before relying on it. Keep client secrets private.
- Supply five end-to-end prompts with an expected response for each.
- The submitter must personally test every exposed tool both standalone and as a custom
  connector in Mistral. Use the release inventory to track both runs per tool. Automated
  checks and the five sample prompts alone cannot satisfy this attestation.
- The same required confirmation authorizes automated calls and acknowledges possible
  removal or recertification after material changes or failed quality checks.

### Test instructions for Mistral

1. Open https://app.staticbot.dev/ and register with a work email or continue with Google. Complete any email verification and use a new workspace without customer data. Leave cloud accounts and repositories disconnected for these tests.
2. In https://chat.mistral.ai/connections use the Staticbot connector configured for review. Server details for the review team are https://mcp.staticbot.dev/mcp over Streamable HTTP with OAuth 2.1. The private Work test used the pre-registered client staticbot-mistral and callback https://callback.mistral.ai/v1/integrations_auth/oauth2_callback. A new custom connector requires the matching client secret in Advanced OAuth Settings. Arrange secure client provisioning before testing if it is missing. The secret is not a reviewer password.
3. Choose Connect, sign in at app.staticbot.dev with the review account and approve Staticbot read and write access. Back in Mistral, verify that the connection shows Valid. Select Try now and run each prompt separately with Staticbot selected.
4. These checks only read data. Decline any request to make changes. Compare results with the same workspace in the Staticbot dashboard. An empty list is valid for a new workspace. An authentication error is not an empty list. Guide: https://www.staticbot.dev/platform/mcp-server

### Sample prompts for Mistral

1. “Use Staticbot Get Account Status to tell me which integrations are connected and what setup is still needed. Omit my personal details and make no changes.”
Expected: The answer matches the workspace’s integration status and identifies any missing setup without starting it.

2. “Use Staticbot Get Guided Migration Workflow to explain how I could rehearse a Lovable migration before going live. Do not start a migration.”
Expected: A plan explains prerequisites, how to check the preview and when to review a live cutover. No resources are created.

3. “Use Staticbot List Migrations to summarize my migrations by status. Do not start or resume anything.”
Expected: The status counts match the workspace, or the answer reports no migrations for a new workspace.

4. “Use Staticbot List Deployments to tell me the status of my latest deployment, if any. Do not deploy or retry anything.”
Expected: The latest deployment and its status match the dashboard, or the answer says there are no deployments.

5. “Use Staticbot List Pending Actions to show what needs my attention, newest first. Do not approve or apply anything.”
Expected: Open items appear in descending date order, or the answer says there are no pending actions. Nothing is approved.

### Supporting description

Use this summary of tool effects when preparing reviewer instructions. Keep it aligned
with `plugins/mistral/README.md`. The current form has no long-description field.

```text
Staticbot deploys web apps, migrates Lovable, Base44, Bolt and Firebase apps to Supabase and hosting you control, and keeps them in sync with the builder.

What the tools can do: many only read. The rest act as you in Staticbot and your connected accounts; check your client's approval settings before enabling writes.
- Publish: deploy, redeploy and roll back apps; build previews; launch a migrated app on its domain; approve production releases; set up Continuous Sync and apply its changes and platform updates to a live app and its database; switch the branch a live site serves.
- Send: push commits and branches to your GitHub repo and manage its webhook; create a Supabase project, write migrated schema, data, users, files and functions into it and change its sign-in URLs; write DNS records into your Cloudflare zone (not nameservers or mail); create and remove hosting on Staticbot, AWS or Cloudflare; turn an app's backend workflows on or off; test a saved Google or Dropbox OAuth client with that provider; send your workspace's email or Slack notifications; file Staticbot bug reports; scan a public website you name.
- Delete: destroy a deployment's hosting and DNS, taking the site offline; abort a deployment; clean a migration target's database, sign-in users or storage; skip sync changes; overwrite target records in a cutover copy; revert backend functions a platform update rebuilt. These cannot be undone.
- Spend: AI bug diagnosis (2 credits), AI merge resolution (1 credit) and priced bug-fix proposals spend Staticbot AI credits; Supabase projects and deployments can add to your cloud bills. No tool buys a plan or takes payment details.
- Change access: reset a migration target's Supabase database password (the old one stops working); choose your app's sign-in page; change an externally hosted app's sign-in domain; change approval levels, release gates and automatic deploys. No tool invites people, shares your workspace or accepts passwords or API keys.
```

## OAuth by client

- **Marketplace**. The form only asks for the authentication method. Confirm registration method, exact production redirect URI, PKCE,
  refresh scopes and credential exchange with Mistral before configuring Keycloak.
  The proposed `staticbot-mistral` in
  `staticbot-control-center/docker/keycloak/shared/mcp/mcp-clients.json` is confidential,
  requires consent and S256, and uses `${MISTRAL_REDIRECT_URI}`. Its default scopes are
  `staticbot:read` and `staticbot:write`, with optional `offline_access`. Use it only if
  Mistral supports this arrangement. Keep secrets out of the bundle and listing text.
- **[Studio debugger](https://docs.mistral.ai/studio/connectors/debugger)**.
  Use `https://console.mistral.ai/build/connectors/debugger/oauth-callback` for debugger tests only.
- **[Vibe Code CLI](https://docs.mistral.ai/vibe/code/cli/mcp-servers)**.
  The default callback is `http://127.0.0.1:47823/callback`.
  An advertised registration endpoint does not guarantee anonymous registration. If necessary,
  configure a separate public client in `config.toml` with that exact loopback URI. A same-name
  entry overrides the plugin server. Request `offline_access` if needed for refresh.
- **[Work custom connectors](https://docs.mistral.ai/vibe/work/web/connectors/mcp-connectors)**.
  On 2026-12-20 the [Work setup dialog](https://chat.mistral.ai/connections) detected
  OAuth 2.1 for `https://mcp.staticbot.dev/mcp`. Advanced OAuth Settings showed
  `https://callback.mistral.ai/v1/integrations_auth/oauth2_callback`, matching the
  production default in `staticbot-control-center/docker/keycloak/shared/mcp/env.sh`.
  This verifies the Work callback only. The form enabled Add connector with a client ID
  and empty secret. The proposed confidential client still requires a secret at token exchange.
  A subsequent production test verified a private Work connection marked Valid.
  Work listed 145 tools (70 read-only and 75 interactive). Get Account Status returned
  account data through the connector. The connection was already active when inspected,
  so the initial consent redirect and token refresh remain unverified.

## Production-only testing

Use `https://mcp.staticbot.dev/mcp` and the issuer
`https://app.staticbot.dev/auth/realms/staticbot` for all hosted tests. Use a dedicated
reviewer workspace in production with disposable projects and no customer resources.
Automatic registration can create a production client. For the proposed confidential
client, check whether `staticbot-mistral` exists before provisioning it. Once configured,
use Advanced OAuth Settings in Work and keep the secret out of logs and review materials.

Work lists dynamic tool discovery as a limitation. Check initial tool visibility and
behavior after tool changes separately.

## Plugin bundle

The folder is `plugins/mistral/`. It uses the Agent Plugins 1.0 format (`plugin.json` with the
`https://agent-plugins.org/schemas/1.0.0/plugin.schema.json` schema). The bundle carries:

- `plugin.json` — the manifest with name, version, description, author, links, and the
  `ai.mistral.vibe` extension
- `mcp.json` — references the remote server `https://mcp.staticbot.dev/mcp` (type `streamable-http`)
- `README.md` — the listing description with the "What the Staticbot tools can do" section
- `skills/` — a copy of the canonical `skills/` (synced by `npm run sync:mistral-plugin`)
- `assets/staticbot-icon.png` — the 512×512 listing icon

Edit skills in `skills/` and the server definition in `scripts/sync-mistral-plugin.mjs`.
Run `npm run sync:mistral-plugin` and commit the regenerated files with the source changes. `npm test`
(`validate:mistral-plugin`) fails when the copy drifts.

## Tools

Every tool carries a `title` plus explicit `readOnlyHint`, `destructiveHint` and `openWorldHint`.
`registerApiTool` requires them through `StaticbotToolAnnotations`, and the smoke test checks the served
descriptors (see `docs/tool-annotations.md`).

## Pre-submission checklist

- [ ] Run `npm test` for local MCP initialization, tool metadata, schemas and bundle validation.
- [ ] Run `npm run preflight:mistral` against production for HTTPS, the unauthenticated
  initialize challenge, protected resource metadata and OpenID Connect discovery.
  This check never signs in, registers a client or invokes a tool.
- [ ] Verify the production Work client and callback. Test consent, scope enforcement, refresh and
  reconnect with a reviewer account. Check authenticated initialize and compare all pages
  of `tools/list` with the release inventory. Test a read-only call and verify write approval.
- [ ] Confirm Marketplace OAuth details and verify reviewer access without follow-up.
- [ ] Prepare the SVG logo, test instructions and five prompts with expected responses.
- [ ] Complete both personal test runs for every tool and review the required agreement.
- [ ] Check the listing links and icon and run the Studio debugger before review.
