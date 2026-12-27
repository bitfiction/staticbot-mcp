# Install the Staticbot plugin

The Staticbot plugin gives a coding agent Staticbot's tools and skills: deploy a web app from its
repository, migrate an app built with Lovable, Base44, Bolt or Firebase to a Supabase project and
hosting you control, and keep it synchronized with later changes in the builder. Find the section for
your agent below.

**If you are a coding agent following a setup prompt:** use the section for the agent you are and run
its terminal commands yourself. Leave the browser sign-in to the user. Where a section needs a
Staticbot API key, tell the user where to create it and how to set it, and never ask them to paste the
key, a password or a token into the conversation. A plugin cannot be loaded into the session that
installed it. When you are done, tell the user what you installed and the one step left for them:
`/reload-plugins` in Claude Code, or a new session in any other agent.

## ChatGPT and Claude chat

Use the native hosted plugin in either chat app. No terminal, local MCP process or API key is needed.

- **ChatGPT:** [Open Staticbot in the ChatGPT plugin directory](https://chatgpt.com/plugins/plugin_asdk_app_6ae3b22b73dc8191b2830ef4b1770d7d), choose **Add**, then sign in to Staticbot.
- **Claude:** [Open Staticbot in Claude's plugin directory](https://claude.ai/plugins/id/e18c52ab-b343-4b2c-8cc1-a2f717f73cc8%40anthropic-plugin-directory), choose **Add**, then sign in to Staticbot.

The [ChatGPT walkthrough](https://www.staticbot.dev/platform/connect/chatgpt) and [Claude walkthrough](https://www.staticbot.dev/platform/connect/claude) show the connection steps and migration prompt. After connecting, start with a read-only request:

```text
Use Staticbot to check my account status and list any missing connections. Don't change anything.
```

For a migration rehearsal, you can then ask:

```text
Guide me through a test migration for my Lovable app. Explain each step, and stop for my approval before making changes.
```

Staticbot's hosted server acts with the access you approve during sign-in. Review the requested
scopes on the consent screen. The [local API key setup](README.md#local-api-key) applies to MCP
clients that launch a server process on your machine.

## Claude Code

```bash
claude plugin marketplace add bitfiction/staticbot-mcp
claude plugin install staticbot@staticbot
claude mcp login plugin:staticbot:staticbot
```

The last command opens Staticbot's sign-in page in the browser. Sign in to Staticbot (or register,
or continue with Google) and approve read and write access to your workspace. Then run
`/reload-plugins` in Claude Code, or start a new session.

- Claude Code 2.1.275 or later can do the first two steps in one:
  `claude plugin install staticbot --marketplace bitfiction/staticbot-mcp`.
- Inside a Claude Code session, the same steps are `/plugin marketplace add bitfiction/staticbot-mcp`,
  `/plugin install staticbot@staticbot`, then `/mcp` to sign in.
- On a machine without a browser (SSH), add `--no-browser` to the login command: it prints the sign-in
  address, and you paste the address you land on back into the terminal.

The sign-in returns to `http://localhost:47821/callback` on your machine, so port 47821 must be free
while you sign in. If the sign-in fails with "Offline tokens not allowed for the user or client",
your account was created before this permission was given to every account:
[contact Staticbot](https://www.staticbot.dev/contact) and we add it.

### Claude Code with an API key instead

If you would rather not sign in through the browser, install the local variant. It runs the same tools
on your machine with a Staticbot API key, and adds a skill for calling Staticbot's REST API directly.
Install one variant, not both.

```bash
claude plugin marketplace add bitfiction/staticbot-mcp
claude plugin install staticbot-local@staticbot
```

Create an API key at [app.staticbot.dev/developer](https://app.staticbot.dev/developer), set it as
`STATICBOT_API_KEY` in the environment that starts Claude Code, and start a new session. The plugin
starts the published `@staticbot/mcp` package with `npx`, so it needs Node.js 20 or newer.

## Codex

```bash
codex plugin marketplace add bitfiction/staticbot-mcp
codex plugin add staticbot@staticbot
```

Codex runs Staticbot on your machine with an API key; signing in through the browser is not available
for Codex yet. Create an API key at [app.staticbot.dev/developer](https://app.staticbot.dev/developer),
set it as `STATICBOT_API_KEY` in the environment that starts Codex (or the ChatGPT desktop app), then
start a new session. Needs Node.js 20 or newer.

## Any other agent

Cursor, GitHub Copilot, VS Code, Gemini CLI, Windsurf and other agents can't sign in to Staticbot's
hosted server yet: its sign-in accepts only the clients Staticbot has registered (Claude Code, ChatGPT,
Claude and Lovable). Run the server on your machine with an API key instead. Create one at
[app.staticbot.dev/developer](https://app.staticbot.dev/developer) and add this to your agent's MCP
configuration, keeping the key in its secret or environment settings:

```json
{
  "mcpServers": {
    "staticbot": {
      "command": "npx",
      "args": ["-y", "--package=@staticbot/mcp", "staticbot-mcp"],
      "env": {
        "STATICBOT_API_KEY": "sk-your-api-key-here"
      }
    }
  }
}
```

Start a new session. Needs Node.js 20 or newer.

The skills are the folders under [`skills/`](skills/) in this repository. Agents that load `SKILL.md`
folders can use them as they are.

## Hosted and local MCP reference

ChatGPT, Claude (claude.ai and the desktop app), Claude Code's hosted plugin, and Lovable use the
hosted server at `https://mcp.staticbot.dev/mcp`. ChatGPT and Claude chat have native plugin listings
at the links above; they can also use manual OAuth connector setup. See [Hosted (OAuth)](README.md#hosted-oauth)
for the registered client details. Codex and other local MCP clients run `@staticbot/mcp` with a
Staticbot API key as described above; they do not use hosted OAuth.
