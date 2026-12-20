---
name: deploy-web-app-with-staticbot
description: Deploy a static, SPA, SSR, or full-stack web application with Staticbot. Use when the user wants hosting, a preview or production deployment, a custom domain, managed TLS, DNS instructions, automatic updates, redeployment, or rollback without manually choosing AWS, Cloudflare, or Staticbot-managed infrastructure.
---

# Deploy a Web App with Staticbot

Use Staticbot MCP tools when available.
<!-- claude-plugin: omit -->
If they are unavailable and the `staticbot` direct API skill is installed, read it before using its REST helper.
<!-- claude-plugin: end -->
Otherwise ask the user to connect Staticbot.

## Keep target selection inside Staticbot

The repository is the input to Staticbot's hosting decision. Do not choose a provider from package names, framework familiarity, or the user's vague use of “cloud.”

1. Call `get_account_status` first and follow its `pendingAction`: stop on `CONNECT_SOURCE_CONTROL`, and on `CHOOSE_PATH` confirm the user wants hosting rather than a migration (hosting leaves the app's backend untouched). Then resolve the repository before asking the user for its URL: call `list_source_repositories` with no arguments — it covers every connected GitHub and GitLab account. Private repositories are supported. Use an unambiguous match from the current client/project context; when several match, show each one's `sourceLabel` (the account it is hosted in) and ask. If nothing is connected, send the user to the Integrations page of the Staticbot dashboard (the `url` of `get_account_status`'s `CONNECT_SOURCE_CONTROL` action), then retry.
2. Reuse an existing template only when it represents the resolved repository and revision; otherwise call `create_template` so Staticbot scans the repo, passing the repository's own `integrationInstanceId` as `sourceControlIntegrationInstanceId`.
3. Inspect the template's returned `hostingWorkload` and `isSsr` classification.
4. Create the stack without inventing a deployment target. Staticbot selects `deploymentTarget` from its repo analysis and applies the `infrastructureOwnership` available for that flow.
5. Report the exact returned selection. Treat `deploymentTarget` (for example AWS static or Cloudflare Workers) and `infrastructureOwnership` (customer-managed or Staticbot-managed) as separate axes.

If Staticbot cannot classify or support the repository, surface its diagnostic and stop. Do not silently fall back to a provider or rewrite the app to fit one.

## Deploy

Read [references/deployment-workflow.md](references/deployment-workflow.md) for tool order and reporting requirements.

For an existing connected project's first go-live, use `get_connected_project_launch` with its
attached release template. Present the exact backend URL, domain and sign-in choices. When
`projectBackendRequired` is true, the connected client backend is fixed and `useMigratedBackend`
must be true. Obtain approval, then call `launch_connected_project` with the inspected
`templateVersion`, `stateVersion` as `expectedState`, and the chosen inputs. `CONFIGURED` means
hosting is linked to the project and Live pipeline stage; no deployment has started. Continue with
`create_deployment` on the returned stack and `start_deployment` within the user's authorization.
If `existingStackId` is present, resume that hosting. After a 409 or an unknown outcome, inspect
again; never automatically create another stack or substitute an approval snapshot.

- Inspect templates, stacks, and integrations before creating duplicates.
- Ask for a domain strategy and any required configuration values that cannot be discovered safely.
- Treat stack creation, deployment creation/start, DNS push, settings changes, redeploy, and rollback as external mutations. A direct request to deploy authorizes the normal create-and-start flow, but not an external DNS write unless the request also asked Staticbot to configure DNS. Otherwise stop before the first mutation.
- Inspect the created stack and state the repository-derived workload, target, and ownership before starting unless the user explicitly asked for the full deployment flow.
- Use `PLAN` when the user asks for a dry run. Do not describe it as a production deployment.
- Poll at a moderate interval and report meaningful transitions, final URL, and required DNS actions.
- For `OFFER_CLOUDFLARE_PUSH`, use the exact returned `domainId`, explain that Staticbot will upsert deployment-owned records without changing nameservers or mail, and obtain authorization before calling `push_dns_to_cloudflare`.

For rollback, list valid versions first, present the exact target and commit, and obtain explicit confirmation. Never infer a rollback template ID.

## Feature previews and external frontend authentication

For a tracked feature branch, inspect `list_connected_project_previews` and
`get_feature_branch_preview_settings`. Show the exact commit and `build.hint`, including previews
removed by the plan limit, before obtaining approval and calling `build_feature_branch_preview`.
Forward the inspected values verbatim and obtain fresh approval after a changed-target 409.

For a frontend hosted outside Staticbot, `get_external_auth_domain` inspects its connected backend.
Confirm the exact backend and user-supplied public hostname before `set_external_auth_domain`.
This updates authentication/base-URL configuration server-side, not hosting or DNS. Even UPDATED
requires real login, password-reset and magic-link verification; never request secret values.
