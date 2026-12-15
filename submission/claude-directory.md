# Claude directory submission

The Claude directory (portal: `claude.ai/directory/manage`, any paid Claude plan) takes two kinds of
listing, and Anthropic asks for both when a plugin uses a remote server:

1. **MCP connector**: the hosted server `https://mcp.staticbot.dev/mcp`. It shows under Connectors in
   claude.ai web, desktop and mobile, and in Cowork. It lists as *Community* after an automatic scan;
   *Verified* happens only if Anthropic escalates it, and there is no application for it.
2. **Plugin bundle**: `plugins/staticbot/` in `bitfiction/staticbot-mcp`, with the skills and a reference
   to the same server URL. Submit it after the connector, from the same organization, and pair the two.

This is the Claude counterpart of the ChatGPT package in `README.md` here. Nothing in this file or in
`plugins/staticbot/` is read by the ChatGPT builder or its submission check.

State on 2026-12-15:

- **Plugin: published.** Version 1.8.10 went live on 2026-12-10 and is listed in Claude Code, Cowork
  and the Claude apps. Its icon is still waiting for its own review. It passed after the word-check
  rounds at 1.8.8 and 1.8.9; see "Plugin bundle" below. The plugin's server is linked to the connector
  listing.
- **Connector: in review.** It came back "Changes requested" on 2026-12-07. The fix saved on
  2026-12-09 put it back in review, where it still was on 2026-12-15. The tools released on
  2026-12-12 added effects that text doesn't name, so the 2026-12-15 text under "Connector
  description" replaces it. While a submission is in review, the listing page shows **Save and
  update submission** and says "Reviewers see what you save here, so you don't need to resubmit."
  To apply the new text: click **Update the copy reviewers see** (see "Connector description"),
  paste the description, then click **Save and update submission**. Escalations for a connector go
  to `mcp-review@anthropic.com` with the listing name, the submitting organization and the status
  shown; `directory@anthropic.com` is for plugins only.

Every tool carries a title (released in mcp 1.8.62). Every tool was run once through a claude.ai
custom connector on 2026-12-06, which is what the portal's "every tool was run" confirmation asks for;
the run log stays outside the repository. Six tools came later: `list_domains`, `get_domain`,
`restore_platform_update_functions`, `enable_continuous_sync`, `get_deployment_runtime_logs` and
`reconnect_migration_target_database`. If the portal asks for that confirmation again, run each once
first. The OAuth client `staticbot-claude-directory` is live in prod (applied and verified 2026-12-05).

## Connector listing

Values to paste. Re-read them against `.codex-plugin/plugin.json` `interface` before submitting.

| Field | Value |
|---|---|
| Server URL | `https://mcp.staticbot.dev/mcp` |
| Name (≤100) | Staticbot |
| One-liner (≤200) | Deploy web apps, migrate Lovable and Base44 apps to infrastructure you control, and keep them in sync. |
| Description (≤2000) | The Claude-only text under "Connector description" below (not the OpenAI `longDescription`) |
| Categories (1–5) | Developer tools (plus whatever else the portal offers that fits) |
| Documentation | https://www.staticbot.dev/platform/mcp-server |
| Privacy policy | https://www.staticbot.dev/privacy |
| Support | https://www.staticbot.dev/contact (hello@staticbot.dev) |
| Icon | `assets/staticbot-icon.png` (512×512 PNG) |
| URL slug | `staticbot`. **Permanent once published.** |

### Connector description

The first connector submission came back "Changes requested" on 2026-12-07, decided automatically:
the server has tools that send, publish, delete, pay or change access, and the listing did not say so.
The directory checks a connector listing as a small plugin, with the listing's description standing in
for a README, so the description must name those effects in plain words. The OpenAI `longDescription`
(290 characters) did not, and stays as it is for ChatGPT. Paste this instead (1987 characters, 1994 if
the portal counts a line break as two; it condenses `plugins/staticbot/README.md`, "What the Staticbot
tools can do"; keep the two in step):

```text
Staticbot deploys web apps, migrates Lovable, Base44, Bolt and Firebase apps to Supabase and hosting you control, and keeps them in sync with the builder.

What the tools can do: many only read. The rest act as you in Staticbot and your connected accounts; Claude asks before calling them unless you always allow them.
- Publish: deploy, redeploy and roll back apps; build previews; launch a migrated app on its domain; approve production releases; set up Continuous Sync and apply its changes and platform updates to a live app and its database; switch the branch a live site serves.
- Send: push commits and branches to your GitHub repo and manage its webhook; create a Supabase project, write migrated schema, data, users, files and functions into it and change its sign-in URLs; write DNS records into your Cloudflare zone (not nameservers or mail); create and remove hosting on Staticbot, AWS or Cloudflare; turn an app's backend workflows on or off; test a saved Google or Dropbox OAuth client with that provider; send your workspace's email or Slack notifications; file Staticbot bug reports; scan a public website you name.
- Delete: destroy a deployment's hosting and DNS, taking the site offline; abort a deployment; clean a migration target's database, sign-in users or storage; skip sync changes; overwrite target records in a cutover copy; revert backend functions a platform update rebuilt. These cannot be undone.
- Spend: AI bug diagnosis (2 credits), AI merge resolution (1 credit) and priced bug-fix proposals spend Staticbot AI credits; Supabase projects and deployments can add to your cloud bills. No tool buys a plan or takes payment details.
- Change access: reset a migration target's Supabase database password (the old one stops working); choose your app's sign-in page; change an externally hosted app's sign-in domain; change approval levels, release gates and automatic deploys. No tool invites people, shares your workspace or accepts passwords or API keys.
```

The 2026-12-15 rewrite adds what the 2026-12-09 text missed: `reconnect_migration_target_database`
(1.8.11) sets a new password on the target Supabase database, and `enable_continuous_sync` (1.8.11)
sets up Continuous Sync. It also names three effects the README already listed: switching the branch
a live site serves, changing the Supabase project's sign-in URLs, and aborting a deployment.

Reviewers don't see the live tool list. The listing keeps a stored copy of the server's tools, and the
page names the day it was read ("Reviewers see the tools Claude read from your server on December 9,
2026" before the 2026-12-15 update, so without it the three 2026-12-12 tools are missing).
**Update the copy reviewers see** has Claude read the current tools, prompts and MCP App through the
connector and store them; it ignores the list the browser holds and can take up to a minute. Click
it whenever tools change while a submission is open, so reviewers compare the current tools with the
current description. If it fails, the portal's sign-in to the connector has probably expired.

The compliance step needs seven acknowledgements: directory guidelines, first-party API, no financial
transfers, no AI media generation, no prompt injection, no conversation data collection, public docs.

**Test and launch.** The portal asks you to confirm that every tool has been run, through MCP Inspector
or as a custom connector in Claude. Do not put credentials in the portal. If the listing goes to
Verified review, a reviewer asks for test access by email. Use the dedicated reviewer account from the
ChatGPT work, never the main testing account. Its email still has to be verified, and it needs the realm
`offline_access` role.

## Authentication: Anthropic-held credentials

Decided 2026-12-05. A directory user cannot type a client ID, so the `staticbot-claude` route used for
custom connectors does not work for a listing. We also chose not to let Claude register itself: Claude
registers a new client on every fresh connection, and the realm caps anonymous registration at 200
clients (`max-clients`), which would also lock out Lovable's connector.

The client is live in prod. It was applied and verified on 2026-12-05: prod's sign-in page accepts it with the full scope set including `offline_access`, a foreign redirect gets 400, and a token request without the secret is rejected.

- `staticbot-claude-directory` is in `staticbot-control-center/docker/keycloak/shared/mcp/mcp-clients.json`
  (control-center commit `57cea61`). It is confidential, uses redirect URI exactly
  `https://claude.ai/api/mcp/auth_callback` and PKCE S256, has default scopes `staticbot:read` and
  `staticbot:write`, and has optional scope `offline_access`. That last one matters: the ChatGPT connect
  failed with `invalid_scope` until `offline_access` was attached to its client. Apply it to prod from
  that folder, then verify:
  `KC_ADMIN=… KC_ADMIN_PASSWORD=… ./apply-mcp-clients.sh prod apply staticbot-claude-directory` and
  `… prod verify staticbot-claude-directory`. The apply prints the secret, and nowhere else shows it.
- In the portal: Authentication requirement **Always required** → OAuth sign-in → **Anthropic-held
  client credentials**. Enter the client ID, choose **Anthropic holds a client secret** and enter the
  secret. The portal never shows the secret again. Later changes go through the listing's
  *Connection & authentication* section, and a new client ID waits for a reviewer.
- Keep the public `staticbot-claude` client. It is what people use when they add the URL as a custom
  connector, which never uses the portal's secret.

Claude-side requirements to keep in mind:

- Anthropic connects from `160.79.104.0/21`, so nothing in front of Keycloak or the MCP ingress may
  block that range.
- Discovery, registration and token calls time out after 10 s, and refresh calls after 30 s.
- An unauthenticated request must get a 401 (already true). A dead refresh token must get
  `invalid_grant`.

## Tools

Every tool now has a `title` plus explicit `readOnlyHint`, `destructiveHint` and `openWorldHint`.
`registerApiTool` requires them through `StaticbotToolAnnotations`, and the smoke test checks the served
descriptors (see `docs/tool-annotations.md`). Release the MCP server with `release.sh` before
submitting, so the portal's scan sees the titles. The titles are additive for ChatGPT: its submission
check compares only the three hints, and OpenAI's own examples use the same `title` field.

Other review rules we already meet:

- Tool names are at most 64 characters.
- Reads and writes are separate tools.
- No tool accepts credentials.
- The server calls only Staticbot's own API, on Staticbot's domain.

## Plugin bundle

- The folder is `plugins/staticbot/`. The directory refuses paths outside the plugin folder and
  symbolic links, so the bundle carries a **copy** of `skills/` and the icon. Edit skills in `skills/`,
  run `npm run sync:claude-plugin` and commit both. `npm test` (`validate:claude-plugin`) fails when the
  copy drifts, and `check-versions.mjs` keeps its `version` with the package. Raise the version on every
  release, because the directory picks up each commit on the tracked branch.
- It references the remote server (`.mcp.json`, `type: http`), so it works in claude.ai chat, which
  ignores local servers. It does not declare `network.hosts`: the portal refused that field on 2026-12-07.
- Validate with `claude plugin validate ./plugins/staticbot`. It passed on 2026-12-05 with nothing to
  report. The portal runs more checks, a safety scan and a policy review.
- The connector's first submission came back "Changes requested" on 2026-12-07, decided automatically
  (see "Connector description"). The plugin is checked the same way: its server has tools that send, publish, delete, pay or change access, and the README,
  manifest and component descriptions did not say so. The directory reads `plugin.json` for name,
  one-liner, author and links, `README.md` for the description, and `.mcp.json` for the server. The
  README's "What the Staticbot tools can do" section answers it; when a tool adds a new kind of
  effect (a new external account, a new way to send, delete or spend), add it there and to the
  connector description. On 2026-12-09 both gained three effects the first version missed:
  `restore_platform_update_functions` (reverts a platform update's rebuilt functions on the live
  backend), the email and Slack notifications some actions make Staticbot send (named in
  `check_connected_project_cutover`'s description), and `test_connection_credentials`, which sends a
  saved OAuth client to Google's or Dropbox's token endpoint. The old README also
  claimed the server "reaches nothing outside" the user's organization, which the GitHub, Supabase
  and Cloudflare writes contradict.
- The portal's validation (2026-12-07, at `4dd7df1`) is stricter than `claude plugin validate` for an
  organization that is not Verified. It refused the bundle for two reasons: it shipped a script and an
  HTML file (only Markdown, text, JSON, YAML and images are accepted), and `plugin.json` had a field
  outside the allowed list (`$schema`, which Claude Code ignores; on revalidation also `network`, which
  Claude Code reads only from v2.1.328, so the portal's list predates it). It would also have refused anything
  that reads a credential from the user's machine (`STATICBOT_API_KEY`), and it asked for the icon at
  `.claude-plugin/icon.png`. The sync now leaves out the `staticbot` direct-API skill and the
  Codex-only `agents/openai.yaml` files, copies the icon there, and `--check` fails on a refused file
  type, a `#!` file, a mention of `STATICBOT_API_KEY` or a `$…KEY`/`$…TOKEN` shell variable (revalidation flagged the
  write-freeze probe's `$ACCESS_TOKEN`; it now uses `YOUR_ACCESS_TOKEN` placeholders), a manifest field
  off the accepted list, or a skill linking into `../staticbot/`. Other
  skills name the `staticbot` skill instead of linking to it. Submitting also needs GitHub connected
  in the Claude organization itself; a connection made in another organization doesn't count.
- The plugin's next review (2026-12-10, at 1.8.8) matched words in every file and asked to remove
  install, download and shell commands, package manager names, `$VARIABLES`, settings and agent file
  names (the README named `.mcp.json`), hook names, `--options`, character codes, address-like code,
  and web and email addresses. Addresses may stay only in the README and in the link fields of
  `plugin.json` and `.mcp.json`. The skills now name other skills instead of linking into their
  folders, point at the dashboard links the tools return (`get_account_status`'s `url`,
  `create_migration`'s Firebase page, `browserUrl`) instead of hardcoding addresses, and describe the
  write-freeze probe and the DNS checks in words. Lines that only Codex and the root plugin need (the
  direct-API fallback, the setup guides for other assistants) sit between
  `<!-- claude-plugin: omit -->` and `<!-- claude-plugin: end -->`, and the sync leaves them out of
  the copy. `--check` fails on every pattern above, so a skill edit cannot bring one back.
  The 1.8.9 review then flagged only `staticbot-live-migration.md` in prose, read as a domain under
  `.md` (Moldova). File names inside `[text](target)` links passed, so `--check` now looks for
  domain-like names outside links, `.md` included.
- The 1.8.11 review (2026-12-13, at `46531ef`) refused the version for the code blocks in
  `live-migrate-ai-built-app/assets/maintenance-page.md` and `live-migrate-lovable-app/references/write-freeze.md`,
  although neither file had changed since 1.8.10, which passed with them. The policy text says an
  update that changes the text of a plugin holding a code block is not accepted automatically, so any
  edit anywhere in the bundle would have been refused while those blocks were there. Both files now describe
  the page and the SQL in words, and the exact markup and SQL sit in omit blocks for Codex and the root
  plugin. `--check` fails on a code fence in any bundle file. The same review waived "May use a credential
  from the user's machine" for that version.
- How a version moves through the plugin page: the directory picks up a pushed commit as a new
  version (check the **Versions** tab), **Submit latest version** sends it, and it goes Submitted →
  Security scan → Approved → Published. A refused version shows "Needs changes" with "Directory policy
  refused this version", naming up to five files but not the matching text. The page also says new
  listings and updates can take up to an hour to show in the directory.
- Under Content → Connectors the portal first showed the server as "Unregistered · Installs will ask
  the user to trust this server", with **Register server** and **Link existing listing**. **Link
  existing listing** pairs it with the connector listing, and that worked before the connector
  listing was approved (2026-12-10). Neither button is in the directory docs.
- The icon is taken only at the first portal save or submission; changing it later does nothing.
- The repository must be public before the listing goes live.
- Why not submit the repository root: its plugin starts `npx` without a pinned version, which blocks
  in the directory, and it needs a local API key that claude.ai cannot provide. Since 2026-12-12 our
  own marketplace (`/plugin marketplace add bitfiction/staticbot-mcp`) lists this bundle as
  `staticbot` (hosted server, browser sign-in) and the repository root as `staticbot-local` (API key),
  so `INSTALL.md` can tell a coding agent to install the plugin and start the sign-in.

## Open questions

- **Claude Code sign-in (answered 2026-12-07).** Claude Code does not use either claude.ai client. With
  no client configured it tries to register itself, and our Keycloak (no CIMD, self-registration only
  for `*.lovable.dev`) refuses: "This service doesn't accept sign-ins from Claude Code." The bundle's
  `.mcp.json` therefore names a pre-registered public client, `oauth.clientId: staticbot-claude-code`
  with `oauth.callbackPort: 47821` (redirect `http://localhost:47821/callback`), defined in
  control-center `docker/keycloak/shared/mcp/mcp-clients.json`. A server configured that way goes
  straight to Keycloak's sign-in page with that client, PKCE S256 and both Staticbot scopes (checked
  with `claude mcp login --no-browser`). The plugin docs say a plugin's `.mcp.json` has "the same shape
  as a project `.mcp.json`" but do not mention `oauth`, so after the client is applied to prod, sign in
  once through the bundle itself (`claude --plugin-dir ./plugins/staticbot`, `/mcp`) before submitting.
- Whether the portal accepts a public client with no secret, in which case `staticbot-claude` could be
  entered as it is. The docs say confidential.
- MCP Apps (interactive UI in chat) are a separate decision. In Claude, embedded pages are available
  only under a Verified listing, and OpenAI Apps SDK widgets would need migrating to the MCP Apps SDK.

Sources: claude.com/docs/directory/publish, /docs/connectors/building/submission, /review-criteria,
/authentication, /docs/connectors/verification, /docs/plugins/submit, /pre-submission-checklist,
/platform-support, /build (read 2026-12-05).
