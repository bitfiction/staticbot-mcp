import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import type { ToolContext } from "../context.js";
import { apiToolResult, registerApiTool } from "../server/api-tool.js";

interface ReportResponse {
  report: { id: string; status: string };
  browserUrl: string;
  pollAfterMs?: number;
}
const pending = new Set(["NEW", "COLLECTING", "DIAGNOSING"]);

export function registerBugReportTools(server: McpServer, { apiFetch, toText }: ToolContext): void {
  registerApiTool(server, "report_app_bug",
    "Report a problem with a connected app and collect read-only evidence. Known-issue matching is free. " +
    "Set allowAiDiagnosis=true only after the user approves spending 2 AI credits if no known issue matches; " +
    "Staticbot-owned findings and failed/refused diagnoses are free. Nothing is applied to the app. " +
    "The workspace allows 20 reports per UTC day (429). Waits up to waitSeconds (default 45, maximum 90) for a finding, then returns " +
    "the saved ID and dashboard URL. Use values above 45 only with a client request timeout over 90 seconds. Returns " +
    "the current status; a pending report is not a diagnosis. " +
    "Use get_bug_report to continue; never file a duplicate because investigation is slow or polling fails. " +
    "Applying a returned platformUpdateId is a separate action requiring user approval.",
    {
      id: z.string().uuid().describe("Connected project ID"),
      symptomText: z.string().trim().min(1).max(4000).describe("What is broken; do not include credentials"),
      whatTheyDid: z.string().max(4000).optional(),
      whenNoticed: z.string().datetime({ offset: true }).optional(),
      allowAiDiagnosis: z.boolean().default(false),
      waitSeconds: z.number().int().min(0).max(90).default(45),
    },
    { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    async ({ id, symptomText, whatTheyDid, whenNoticed, allowAiDiagnosis, waitSeconds }, extra) => {
      const base = `/api/v1/connected-projects/${id}/bug-reports`;
      const deadline = Date.now() + waitSeconds * 1000;
      let result = await apiFetch(base, {
        method: "POST", body: JSON.stringify({ symptomText, whatTheyDid, whenNoticed, allowAiDiagnosis }),
        signal: extra.signal,
      }) as ReportResponse;
      const reportId = z.string().uuid().safeParse(result?.report?.id);
      if (!reportId.success) return apiToolResult(result, toText);
      while (pending.has(result.report.status) && Date.now() < deadline && !extra.signal.aborted) {
        try {
          await delay(Math.min(Math.max(result.pollAfterMs ?? 5000, 1000), deadline - Date.now()), undefined,
            { signal: extra.signal });
          if (Date.now() >= deadline) break;
          const next = await apiFetch(`${base}/${reportId.data}`, {
            signal: AbortSignal.any([extra.signal, AbortSignal.timeout(Math.max(1, deadline - Date.now()))]),
          }) as ReportResponse;
          if (next?.report?.id !== reportId.data) break;
          result = next;
        } catch {
          // Filing succeeded. Preserve its ID even if a later read times out or is cancelled.
          break;
        }
      }
      return apiToolResult(result, toText);
    },
  );
  registerApiTool(server, "get_bug_report",
    "Read an app bug report's current status and approved verdict. With no reportId, list the project's " +
    "latest 50 reports and whether reporting is enabled. Raw evidence, operator notes and unreviewed AI " +
    "opinions are withheld. Respects organization ownership and delegated read permissions. " +
    "Use the returned pollAfterMs while NEW, COLLECTING or DIAGNOSING; NEEDS_CREDITS needs a credit purchase, " +
    "OPERATOR_REVIEW waits for Staticbot, and NO_SIGNATURE means the free investigation found no known issue. " +
    "This call does not spend credits, apply a fix or restart an investigation.",
    { id: z.string().uuid(), reportId: z.string().uuid().optional() },
    { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ id, reportId }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/bug-reports${reportId ? `/${reportId}` : ""}`), toText),
  );
}
