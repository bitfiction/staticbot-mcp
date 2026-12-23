# Staticbot plugin for Mistral

[Staticbot](https://www.staticbot.dev) deploys web apps from a source repository, migrates apps built
with Lovable, Base44, Bolt or Firebase to a Supabase project and hosting the customer controls, and keeps
a migrated app synchronized with later changes in the original builder. This plugin gives Mistral the
Staticbot tools and the skills that teach it how to run those workflows safely.

## Getting started

Copy this directory, including `plugin.json` and `mcp.json`, to `~/.vibe/plugins/staticbot/`
or to `.vibe/plugins/staticbot/` in a trusted project. Restart Vibe Code and check `/mcp` for
the plugin's server. Use `/mcp login <name>` with the displayed name. A server with the same
name in `config.toml` takes precedence.

Sign-in requires compatible OAuth registration. Staticbot's hosted sign-in with Vibe is still
under verification. Never put a client secret or token in the plugin. See the
[Vibe plugin guide](https://docs.mistral.ai/vibe/code/cli/plugins).

## What the plugin contains

- **The Staticbot connector** (`mcp.json`): Staticbot's hosted MCP server at
  `https://mcp.staticbot.dev/mcp`. Connecting it opens Staticbot's sign-in page
  (`app.staticbot.dev`), where the user signs in and approves read and write access to their own
  Staticbot workspace.
- **Skills** (`skills/`):
  - `deploy-web-app-with-staticbot`: host a static, SPA, SSR or full-stack app, with previews,
    custom domains, DNS checks, redeploys and rollbacks.
  - `migrate-vibe-coded-app`: move an app's database, auth, storage and functions off its builder,
    and review the migration plan before anything runs.
  - `guided-migration`: the step-by-step test migration offered on the Staticbot website.
  - `live-migrate-ai-built-app`, `live-migrate-lovable-app`, `live-migrate-base44-app`: plan a
    production cutover for an app that already has users.
  - `sync-vibe-coded-app`: review and apply Continuous Sync runs.
  - `change-my-app`: change an app already on Staticbot and follow each commit to the preview and the
    live site.

## What the Staticbot tools can do

Some tools only read data. Others change the signed-in user's Staticbot workspace,
and many of them also act on the accounts the user has connected to Staticbot: GitHub, Supabase,
Cloudflare and AWS. Every tool is marked as read-only or not, and as destructive or not, so you can
review the effects. Check your client’s approval settings before enabling writes.
Destroying a deployment and cleaning a migration target also need a confirmation value that Mistral
sets only after the user has agreed to that specific action.

In plain words, the tools can:

- **Publish.** Deploy, redeploy and roll back websites and apps; build previews; launch a migrated app
  on its domain; approve a release to production; set up Continuous Sync for a migrated app, and apply
  its changes and platform updates to a live app and its database; and switch the live site between Staticbot's mirror branch and the
  builder's own branch. These change what the public sees at the app's address.
- **Send changes and messages to the user's accounts and other services.**
  - GitHub: push commits and branches to the user's repository (the migrated backend settings, sync
    merges, the Staticbot mirror branch, the earlier backend functions when a platform update's rebuild
    is undone, and a temporary data-export function that a migration adds and later removes), and
    create, reset or remove the repository's webhook.
  - Supabase: create a project in the user's Supabase organization; write the migrated schema, data,
    users, files, functions and settings into the target project; and change its sign-in URLs.
  - Cloudflare: write a deployment's DNS records into the user's Cloudflare zone, replacing records of
    the same name. Nameservers and mail records are never changed.
  - Hosting: create, change and remove the hosting resources a deployment needs, on Staticbot's
    infrastructure or the user's own AWS or Cloudflare account.
  - The app's own backend workflows: turn scheduled and record-change workflows on or off. Once on,
    they do whatever the app's workflows do, such as sending email or calling other services.
  - Staticbot: file a bug report about an app and request a fix proposal, which Staticbot's team
    reviews before it is offered.
  - Google and Dropbox: check the OAuth client saved for an app's Google or Dropbox connection by
    sending it, with a deliberately invalid code, to that provider's token endpoint. Nothing changes
    there, and the tool returns only whether the client was recognised.
  - Notifications: some actions make Staticbot email the workspace owner or post to the Slack channel
    they set up for notifications, for example when a cutover check finds changes in the old app, a
    platform update is applied or waiting, or a sync run fails.
  - The web: scan a public website the user names, which fetches that site's pages.
- **Delete.** Destroy a deployment's hosting, CDN and DNS records, which takes that site offline; abort
  a deployment; clean a migration target, which deletes its database objects, sign-in users and
  sessions, or every Storage bucket and file; skip a pending sync change; overwrite target records
  with current builder values during a cutover copy; and replace the backend functions a platform
  update rebuilt with the ones that ran before it, redeployed on the live backend. These cannot be undone, and their tool
  descriptions say so.
- **Spend.** Some tools spend the workspace's Staticbot AI credits and state the price before they
  run: an AI bug diagnosis (2 credits), an AI merge-conflict resolution (1 credit, charged only when
  the merge succeeds) and a priced bug-fix proposal. Creating a Supabase project or a deployment can
  add charges to the user's own Supabase, AWS or Cloudflare bill. No tool buys a plan, adds a payment
  method or charges a card; that happens in the Staticbot dashboard.
- **Change access.** Set a new password on a migration's target Supabase database, through the
  user's connected Supabase account, when a restore can no longer connect to it; anything else that
  signs in to that database with the old password stops working, and the new one is shown only in the
  Staticbot dashboard. Choose the sign-in page an app's users see; change the sign-in domain of an app
  hosted elsewhere; and change how much human approval sync runs, migrations and releases need
  (approval levels, release gates, automatic deploys). No tool invites people, shares a workspace or
  changes who can sign in to Staticbot.

## What it runs and what it sends

- Tool calls go to `https://mcp.staticbot.dev/mcp`, which acts strictly as the signed-in user, within
  the access they approved. It changes only that user's Staticbot organization and the accounts they
  connected to it, as listed above. A migration runs only after the user has reviewed its discovery
  results and confirmed it; choice gates, rollbacks, platform updates and destructive sync changes
  wait for the user. No tool accepts passwords, API keys or other credentials; the user enters those
  in the Staticbot dashboard.
- The plugin contains only Markdown skills and the connector address. Nothing in it runs on the
  user's computer, and it reads no keys or files from there.

## Privacy, terms and support

- Privacy policy: https://www.staticbot.dev/privacy
- Terms of service: https://www.staticbot.dev/terms
- Documentation: https://www.staticbot.dev/platform/mcp-server
- Support: https://www.staticbot.dev/contact or hello@staticbot.dev

## Source

This folder is part of the [staticbot-mcp](https://github.com/bitfiction/staticbot-mcp)
repository. Licensed under MIT.
