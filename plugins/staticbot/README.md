# Staticbot plugin for Claude

[Staticbot](https://www.staticbot.dev) deploys web apps from a source repository, migrates apps built
with Lovable, Base44, Bolt or Firebase to a Supabase project and hosting the customer controls, and keeps
a migrated app synchronized with later changes in the original builder. This plugin gives Claude the
Staticbot tools and the skills that teach Claude how to run those workflows safely.

## Install

In Claude, open **Customize → Plugins**, find Staticbot in the directory and add it; in Claude Code,
run `/plugin directory`. Then connect the Staticbot connector from the plugin's page and sign in to
your Staticbot account.

## What the plugin contains

- **The Staticbot connector** (`.mcp.json`): Staticbot's hosted MCP server at
  `https://mcp.staticbot.dev/mcp`. This is the same server as the Staticbot connector in the Claude
  directory, so someone with both sees one set of tools. Connecting it opens Staticbot's sign-in page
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
  - `staticbot`: operate the Staticbot REST API directly when the connector is not available.

## What it runs and what it sends

- Tool calls go to `https://mcp.staticbot.dev/mcp`, which acts strictly as the signed-in user, within
  the access they approved, and reaches nothing outside their own Staticbot organization. Every tool is
  annotated as read-only or not, and as destructive or not. A migration runs only after the user has
  reviewed its discovery results and confirmed it; choice gates, rollbacks, platform updates and
  destructive sync changes wait for the user. No tool accepts passwords, API keys or other
  credentials; the user enters those in the Staticbot dashboard.
- The `staticbot` skill includes `skills/staticbot/scripts/staticbot-api.sh`, a shell helper used only
  where Claude has a shell (Claude Code, or Cowork on the user's computer). It sends HTTPS requests to
  the Staticbot API (`https://app.staticbot.dev` unless `STATICBOT_API_URL` is set), authenticated with
  the `STATICBOT_API_KEY` environment variable. The key is never passed as an argument.
- Nothing else is installed, downloaded or executed.

## Privacy, terms and support

- Privacy policy: https://www.staticbot.dev/privacy
- Terms of service: https://www.staticbot.dev/terms
- Documentation: https://www.staticbot.dev/platform/mcp-server
- Support: https://www.staticbot.dev/contact or hello@staticbot.dev

## Source

This folder is generated from the [staticbot-mcp](https://github.com/bitfiction/staticbot-mcp)
repository: the skills are copied from its `skills/` folder by `npm run sync:claude-plugin`. Edit them
there, not here. Licensed under MIT.
