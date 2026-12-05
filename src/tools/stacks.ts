import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { ToolContext } from "../context.js";
import { apiToolResult, registerApiTool } from "../server/api-tool.js";
import { findSecretLikeKeys, secretLikeKeysError } from "../secret-policy.js";

/**
 * Registered on every transport. Bodies are unchanged from the original single-file server; the only
 * difference is that apiFetch and toText now arrive per call rather than closing over module state,
 * which is what lets one registry serve both the API-key stdio server and the hosted OAuth one.
 */
export function registerStackTools(server: McpServer, { apiFetch, toText }: ToolContext): void {
// ─── Stacks ──────────────────────────────────────────────────────────────────

registerApiTool(server,
  "list_stacks",
  "List all infrastructure stacks. A stack groups one or more templates with a domain assignment. Each stack can have multiple deployments.",
  {},
  { title: "List stacks", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async () => {
    const data = await apiFetch("/api/v1/stacks");
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "get_stack",
  "Get details of a stack including its templates and config overrides. Every override key is listed; values are returned for location-shaped keys (URLs, regions, names, branches) and \"[REDACTED]\" for credential-shaped ones.",
  {
    id: z.string().uuid().describe("Stack ID"),
  },
  { title: "Get stack", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/stacks/${id}`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "list_stack_template_updates",
  "List newer versions of a stack's infrastructure templates (for example a Staticbot-published update to the built-in AWS static-website infrastructure). Empty when the stack already uses the newest version of each. Each entry carries the current `templateId` to pass to adopt_stack_template_update, the current and latest versions, and a `message` to relay to the user.",
  {
    id: z.string().uuid().describe("Stack ID"),
  },
  { title: "List stack template updates", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  async ({ id }) => {
    const data = await apiFetch(`/api/v1/stacks/${id}/template-updates`);
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "adopt_stack_template_update",
  "Move a stack onto the newest version of one of its infrastructure templates, keeping its config overrides. This deploys nothing: live infrastructure changes only when the infrastructure is redeployed afterwards. Ask the user before adopting, and suggest previewing with a plan on the latest version first. Get `templateId` from list_stack_template_updates.",
  {
    id: z.string().uuid().describe("Stack ID"),
    templateId: z.string().uuid().describe("The template version the stack uses now — `templateId` from list_stack_template_updates"),
  },
  { title: "Adopt stack template update", readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  async ({ id, templateId }) => {
    const data = await apiFetch(`/api/v1/stacks/${id}/template-updates/${templateId}/adopt`, {
      method: "POST",
    });
    return apiToolResult(data, toText);
  }
);

registerApiTool(server,
  "create_stack",
  "Create a new infrastructure stack from a template. A stack ties a template to a domain and becomes deployable. Call list_templates first to find the right templateId. Staticbot analyzes the template's repository and owns the hosting decision: static sites route to the supported AWS static target, SSR/full-stack apps route to the supported Cloudflare Workers target. Report the returned `hostingWorkload`, `deploymentTarget`, and `infrastructureOwnership` fields to the user.\n\n" +
  "**Never invent a provider or an account.** Cloudflare alone accepts an account-placement default during stack creation because a customer Worker stack pins its connected integration and resolved zone. If the user wants that, call list_cloudflare_hosting_targets, let them choose, then preflight_cloudflare_hosting and pass the preflighted `value` as cloudflareChoice. Otherwise omit it for Staticbot hosting. For an AWS static site, create the stack first, then call list_aws_hosting_targets with its stackId and pass the selected `value` to create_deployment as targetAccountId. There is no AWS account field on create_stack.\n\n" +
  "For templates that use Supabase, pass supabaseIntegrationInstanceId + supabaseProjectRef. Staticbot fills and refreshes the declared Supabase configuration from the connected account; never ask the user for Supabase API keys.",
  {
    name: z.string().describe("Human-readable name for the stack (e.g. 'My Portfolio Site')"),
    templateId: z.string().uuid().describe("Template ID — get this from list_templates"),
    configOverrides: z.record(z.string()).optional().describe(
      "Non-secret key/value overrides for template config variables. See get_template for available keys. Never put passwords, tokens, private keys, or provider credentials here — secret-looking keys are REJECTED, not ignored, because this connection cannot carry credential values."
    ),
    domainOption: z.discriminatedUnion("type", [
      z.object({
        type: z.literal("AUTO_GENERATED"),
      }).describe("Let Staticbot generate a subdomain automatically (fastest, good for testing)"),
      z.object({
        type: z.literal("CUSTOM_DOMAIN"),
        domainName: z.string().describe("Your custom domain (e.g. 'example.com')"),
      }).describe("Use your own domain — you'll need to set up DNS records later"),
      z.object({
        type: z.literal("EXISTING_DOMAIN"),
        dnsDomainId: z.string().uuid().describe("ID of a DNS domain already registered in Staticbot"),
      }).describe("Reuse a domain already managed in Staticbot"),
    ]).describe("How to assign a domain to this stack"),
    supabaseIntegrationInstanceId: z.string().uuid().optional().describe(
      "Optional. Supabase integration instance ID from list_integration_instances. Combined with supabaseProjectRef, enables auto-refresh of anon keys from Supabase Management API on each deploy — you never have to manually rotate."
    ),
    supabaseProjectRef: z.string().optional().describe(
      "Optional. Supabase project reference (the subdomain part of https://<ref>.supabase.co) — get it from list_supabase_projects. Must be set together with supabaseIntegrationInstanceId to enable auto-refresh."
    ),
    cloudflareChoice: z.string().optional().describe(
      "Optional, Cloudflare Workers / SSR apps only. Where to host the app: the `value` of a choice from list_cloudflare_hosting_targets (its `managed.value` for Staticbot hosting, or a `customerOptions[].value` for the user's own Cloudflare account). Omit for Staticbot hosting. Only pass a value that response returned, and only after preflight_cloudflare_hosting returned ok — the domain must already live in one of that account's zones."
    ),
  },
  { title: "Create stack", readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  async ({ name, templateId, configOverrides, domainOption, supabaseIntegrationInstanceId, supabaseProjectRef, cloudflareChoice }) => {
    // The only free-form map on this tool, and so the only place a credential could be smuggled
    // in past a schema that otherwise names every field. Checked rather than merely documented.
    const secretLikeKeys = findSecretLikeKeys(configOverrides);
    if (secretLikeKeys.length > 0) {
      return apiToolResult(
        secretLikeKeysError(secretLikeKeys, "https://app.staticbot.dev/integrations"), toText);
    }

    const body: Record<string, unknown> = {
      name,
      templateId,
      configOverrides: configOverrides ?? {},
      domainOption,
    };
    // Only forward picker fields when both are set — one without the other is a
    // configuration error that would leave the Stack unable to self-refresh.
    if (supabaseIntegrationInstanceId && supabaseProjectRef) {
      body.supabaseIntegrationInstanceId = supabaseIntegrationInstanceId;
      body.supabaseProjectRef = supabaseProjectRef;
    }
    // Only forward a hosting choice the user actually made. The server resolves the zone and
    // re-validates the choice, so a stale one fails loudly rather than deploying somewhere wrong.
    if (cloudflareChoice) {
      body.cloudflareChoice = cloudflareChoice;
    }
    const data = await apiFetch("/api/v1/stacks", {
      method: "POST",
      body: JSON.stringify(body),
    });
    return apiToolResult(data, toText);
  }
);
}
