# Mistral directory submission

The Mistral Le Chat connector directory lists remote MCP servers that Mistral users can add from the
connectors gallery. This is the Mistral counterpart of the ChatGPT package in `README.md` and the
Claude directory package in `claude-directory.md`.

## State

Prepared 2026-12-15. Nothing has been submitted yet. The Keycloak client `staticbot-mistral` is
defined in `staticbot-control-center/docker/keycloak/shared/mcp/mcp-clients.json` but has not been
applied to any environment.

## Connector listing

Values to paste into Mistral's connector submission portal. Re-read them against
`.codex-plugin/plugin.json` `interface` before submitting.

| Field | Value |
|---|---|
| Server URL | `https://mcp.staticbot.dev/mcp` |
| Name | Staticbot |
| One-liner | Deploy web apps, migrate Lovable and Base44 apps to infrastructure you control, and keep them in sync. |
| Description | See "Connector description" below |
| Categories | Developer tools |
| Documentation | https://www.staticbot.dev/platform/mcp-server |
| Privacy policy | https://www.staticbot.dev/privacy |
| Support | https://www.staticbot.dev/contact (hello@staticbot.dev) |
| Icon | `assets/staticbot-icon.png` (512×512 PNG) |

### Connector description

The description must name every kind of effect the tools have, in plain words. The Claude directory
rejected the first submission because the listing did not say the tools can send, publish, delete,
spend or change access. Paste this (mirrors the "What the Staticbot tools can do" section of
`plugins/mistral/README.md`; keep the two in step):

```text
Staticbot deploys web apps, migrates Lovable, Base44, Bolt and Firebase apps to Supabase and hosting you control, and keeps them in sync with the builder.

What the tools can do: many only read. The rest act as you in Staticbot and your connected accounts; Mistral asks before calling them unless you always allow them.
- Publish: deploy, redeploy and roll back apps; build previews; launch a migrated app on its domain; approve production releases; set up Continuous Sync and apply its changes and platform updates to a live app and its database; switch the branch a live site serves.
- Send: push commits and branches to your GitHub repo and manage its webhook; create a Supabase project, write migrated schema, data, users, files and functions into it and change its sign-in URLs; write DNS records into your Cloudflare zone (not nameservers or mail); create and remove hosting on Staticbot, AWS or Cloudflare; turn an app's backend workflows on or off; test a saved Google or Dropbox OAuth client with that provider; send your workspace's email or Slack notifications; file Staticbot bug reports; scan a public website you name.
- Delete: destroy a deployment's hosting and DNS, taking the site offline; abort a deployment; clean a migration target's database, sign-in users or storage; skip sync changes; overwrite target records in a cutover copy; revert backend functions a platform update rebuilt. These cannot be undone.
- Spend: AI bug diagnosis (2 credits), AI merge resolution (1 credit) and priced bug-fix proposals spend Staticbot AI credits; Supabase projects and deployments can add to your cloud bills. No tool buys a plan or takes payment details.
- Change access: reset a migration target's Supabase database password (the old one stops working); choose your app's sign-in page; change an externally hosted app's sign-in domain; change approval levels, release gates and automatic deploys. No tool invites people, shares your workspace or accepts passwords or API keys.
```

## Authentication: Mistral-held credentials

The Keycloak client `staticbot-mistral` is a **confidential** client, following the same pattern as
`staticbot-claude-directory`. Mistral holds the client secret; a directory user never sees it.

- Client ID: `staticbot-mistral`
- Redirect URI: `https://callback.mistral.ai/v1/integrations_auth/oauth2_callback` (confirm the
  authoritative value in Mistral's connector portal before applying)
- PKCE: S256 enforced
- Default scopes: `staticbot:read`, `staticbot:write`
- Optional scope: `offline_access`
- Consent: required

### Applying the client

From `staticbot-control-center/docker/keycloak/shared/mcp/`:

```bash
KC_ADMIN=… KC_ADMIN_PASSWORD=… ./apply-mcp-clients.sh prod apply staticbot-mistral
KC_ADMIN=… KC_ADMIN_PASSWORD=… ./apply-mcp-clients.sh prod verify staticbot-mistral
```

The apply prints the secret, and that is the only place it appears. Enter it with the client ID in the
Mistral connector portal under Authentication → OAuth sign-in → Mistral-held client credentials.

## Plugin bundle

The folder is `plugins/mistral/`. It uses the Agent Plugins 1.0 format (`plugin.json` with the
`https://agent-plugins.org/schemas/1.0.0/plugin.schema.json` schema). The bundle carries:

- `plugin.json` — the manifest with name, version, description, author, links, and the
  `ai.mistral.vibe` extension
- `.mcp.json` — references the remote server `https://mcp.staticbot.dev/mcp` (type `streamable-http`)
- `README.md` — the listing description with the "What the Staticbot tools can do" section
- `skills/` — a copy of the canonical `skills/` (synced by `npm run sync:mistral-plugin`)
- `assets/staticbot-icon.png` — the 512×512 listing icon

Edit skills in `skills/`, run `npm run sync:mistral-plugin` and commit both. `npm test`
(`validate:mistral-plugin`) fails when the copy drifts.

## Tools

Every tool carries a `title` plus explicit `readOnlyHint`, `destructiveHint` and `openWorldHint`.
`registerApiTool` requires them through `StaticbotToolAnnotations`, and the smoke test checks the served
descriptors (see `docs/tool-annotations.md`). Release the MCP server with `release.sh` before
submitting, so the portal's scan sees the titles.

Other review rules already met:

- Tool names are at most 64 characters.
- Reads and writes are separate tools.
- No tool accepts credentials.
- The server calls only Staticbot's own API, on Staticbot's domain.

## Pre-submission checklist

- [ ] Apply `staticbot-mistral` to prod and verify it
- [ ] Confirm the exact redirect URI in Mistral's connector portal
- [ ] Enter the client ID and secret in Mistral's connector portal
- [ ] Run `npm run sync:mistral-plugin` and commit the bundle
- [ ] Release the MCP server so the portal's scan sees current tool titles
- [ ] Verify the icon, description, and all links render correctly
- [ ] Test the OAuth flow end-to-end with the reviewer account
- [ ] Confirm the reviewer account has the realm `offline_access` role

## Open questions

- Whether Mistral requires a plugin bundle in addition to the connector listing, or lists the
  connector alone (as of 2026-12-15, no public documentation confirms this).
- Whether Mistral's portal has the same word-check restrictions as the Claude directory (no code
  blocks, no shell commands, no $VARIABLES in skill files). The Mistral bundle currently includes
  skill files as-is from `skills/`; if Mistral applies similar restrictions, a transform step like
  the Claude sync's omit-block handling will be needed.
- Whether Mistral supports `offline_access` for refresh tokens, as OpenAI and Anthropic do.

Sources: docs.mistral.ai/le-chat/knowledge-integrations/connectors/mcp-connectors,
docs.mistral.ai/studio/connectors (read 2026-12-15).
