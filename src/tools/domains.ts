import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { ToolContext } from "../context.js";
import { apiToolResult, registerApiTool } from "../server/api-tool.js";

/**
 * The dashboard's Domains screens for agents: the same verdicts as the app's domain list and domain page
 * (staticbot-app DomainFactsQuery), so an agent and the dashboard never disagree about a domain. Both are reads of
 * stored facts; the records a deployment needs stay on get_deployment / get_worker_app_dns.
 */
export function registerDomainTools(
  server: McpServer,
  { apiFetch, toText }: ToolContext,
): void {
  registerApiTool(server,
    "list_domains",
    "List the workspace's domains, in the order the dashboard shows them: the user's own domains first (each " +
      "subdomain right after its parent), then Staticbot addresses (staticbotAddress=true, free addresses such as " +
      "abcd12345678.frever.net that need no DNS setup). Each row has fullName, dnsHost (the provider that answers " +
      "for its records, null when unknown or never checked), a status with statusLabel to show the user, usedBy " +
      "(stack names) and lastCheckedAt. Use it to answer which domains the user has, or to find a domain's id for " +
      "get_domain. \"In use\" means a stack lists the domain; it does not mean its records already point at the " +
      "site. Read-only.",
    {},
    { title: "List domains", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async () => {
      const data = await apiFetch("/api/v1/dns-domains/overview");
      return apiToolResult(data, toText);
    },
  );

  registerApiTool(server,
    "get_domain",
    "Get one domain's facts: dnsHost (where DNS records are added) and registrar (where nameservers are " +
      "changed), which can be different companies; recordsGuideUrl and nameserverGuideUrl (Staticbot's guide for " +
      "each provider; give the user these links); the latest DNS check (audit: nameservers, registered, " +
      "staticbotManaged, auditError); status with statusLabel; and usedBy (each stack with its latest " +
      "deploymentId and deploymentStatus). For the exact records a site needs, call get_deployment with a " +
      "usedBy deploymentId (or get_worker_app_dns for a Cloudflare Workers deployment); never invent records " +
      "from these facts. A Staticbot address has no provider or guide and needs nothing from the user. A null " +
      "audit means the domain was never checked. Read-only; it reads stored facts and does not query DNS.",
    {
      domainId: z.string().uuid().describe("Domain id from list_domains, or a dns item's domainId from get_deployment"),
    },
    { title: "Get domain", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ domainId }) => {
      const data = await apiFetch(`/api/v1/dns-domains/${domainId}/facts`);
      return apiToolResult(data, toText);
    },
  );
}
