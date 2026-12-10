import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { ToolContext } from "../context.js";
import { configureToolTelemetry } from "./api-tool.js";
import { registerBugReportTools } from "../tools/bug-reports.js";
import { registerAccountTools } from "../tools/account.js";
import { registerBackendOperationTools } from "../tools/backend-operations.js";
import { registerAwsHostingTools } from "../tools/aws-hosting.js";
import { registerCloudflareHostingTools } from "../tools/cloudflare-hosting.js";
import { registerConnectedProjectTools } from "../tools/connected-projects.js";
import { registerCutoverTools } from "../tools/cutover.js";
import { registerDeploymentDnsTools } from "../tools/deployment-dns.js";
import { registerDomainTools } from "../tools/domains.js";
import { registerDeploymentManagementTools } from "../tools/deployment-management.js";
import { registerDeploymentTools } from "../tools/deployments.js";
import { registerGateTools } from "../tools/gates.js";
import { registerGuidedMigrationTool } from "../tools/guided-migration.js";
import { registerMigrationTools } from "../tools/migrations.js";
import { registerSiteScanTools } from "../tools/site-scans.js";
import { registerProjectOperationTools } from "../tools/project-operations.js";
import { registerProjectReleaseTools } from "../tools/project-release.js";
import { registerProjectLaunchTools } from "../tools/project-launch.js";
import { registerStackTools } from "../tools/stacks.js";
import { registerTemplateTools } from "../tools/templates.js";

export const SERVER_NAME = "staticbot";
export const SERVER_VERSION = "1.8.10";

/**
 * The tool registry, shared by every transport.
 *
 * Single definition on purpose: with a copy per transport, stdio and hosted drift into subtly
 * different tool sets, and the divergence only surfaces when a customer reports a tool behaving
 * differently in ChatGPT than in Claude Code.
 *
 * Transport-specific tools are NOT registered here — see `registerLovableSyncBridge`, which is
 * stdio-only because it depends on a browser extension reaching the user's own machine.
 */
export function createServer(context: ToolContext): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: "For the Staticbot website's Lovable or Base44 migration prompt, read get_guided_migration_workflow and check get_account_status. Follow Staticbot's pending actions and obtain the user's required approvals. Enter credentials in the Staticbot dashboard or the client's secure configuration." },
  );

  configureToolTelemetry(server, context);

  // Registered first so it reads first in the tool list: it is the call that tells an agent
  // what is connected and what the user still has to choose.
  registerAccountTools(server, context);
  registerGuidedMigrationTool(server);
  registerSiteScanTools(server, context);
  registerTemplateTools(server, context);
  registerStackTools(server, context);
  registerDeploymentTools(server, context);
  registerDeploymentDnsTools(server, context);
  registerDomainTools(server, context);
  registerAwsHostingTools(server, context);
  registerCloudflareHostingTools(server, context);
  registerDeploymentManagementTools(server, context);
  registerMigrationTools(server, context);
  registerConnectedProjectTools(server, context);
  registerProjectOperationTools(server, context);
  registerBugReportTools(server, context);
  registerProjectReleaseTools(server, context);
  registerProjectLaunchTools(server, context);
  registerBackendOperationTools(server, context);
  registerCutoverTools(server, context);
  registerGateTools(server, context);

  return server;
}
