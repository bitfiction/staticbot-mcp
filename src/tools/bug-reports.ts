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
    { title: "Report app bug", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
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
    "RESOLVED_BY_OPERATOR means Staticbot's team answered: show operatorReply to the user, with resolvedAt. " +
    "resolutionType is FALSE_POSITIVE (that warning can be ignored), STATICBOT_FIX_PLANNED (not fixed yet), " +
    "STATICBOT_FIXED, EXPECTED_BEHAVIOUR, CUSTOMER_CONFIGURATION_REQUIRED (the user must change a setting) or OTHER. " +
    "Never describe a planned fix as delivered, and ask before acting on steps in the reply. " +
    "This call does not spend credits, apply a fix or restart an investigation. For repair preview options and pricing, read get_bug_fix_preview.",
    { id: z.string().uuid(), reportId: z.string().uuid().optional() },
    { title: "Get bug report", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ id, reportId }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/bug-reports${reportId ? `/${reportId}` : ""}`), toText),
  );
  registerApiTool(server, "get_bug_fix_preview",
    "Read a bug report's linked repair, current AI credit price, eligibility, preview and customer verification state. " +
    "A successful build or promotion is not evidence that the original bug is fixed. Previews use the current backend/data. " +
    "Open the project's dashboard to review, test, promote or discard the linked change through Changes.",
    { id: z.string().uuid(), reportId: z.string().uuid() },
    { title: "Get bug fix preview", readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    async ({ id, reportId }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/bug-reports/${reportId}/fix-preview`), toText),
  );
  registerApiTool(server, "prepare_bug_fix_preview",
    "Prepare an operator-reviewed frontend repair linked to a completed bug diagnosis. Read get_bug_fix_preview first. " +
    "Only call after the user approves the returned credit price and acknowledges that testing uses their current backend and can change real data. " +
    "The repair is priced separately from diagnosis and charged only for a valid proposed change. Does not publish the change. " +
    "Repeated submissions return the existing request. Set previousChangeId only after explicit approval for another paid attempt " +
    "after an ended request or a live check reporting still broken. Review and promote/discard in the dashboard Changes tab.",
    { id: z.string().uuid(), reportId: z.string().uuid(), acceptedPriceCredits: z.number().int().min(0),
      acknowledgeSharedBackend: z.literal(true), previousChangeId: z.string().uuid().optional() },
    { title: "Prepare bug fix preview", readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    async ({ id, reportId, ...body }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/bug-reports/${reportId}/fix-preview`,
      { method: "POST", body: JSON.stringify(body) }), toText),
  );
  registerApiTool(server, "record_bug_fix_check",
    "Record the customer's result after they deploy the promoted repair through their normal production steps and reproduce the original problem on the live app. " +
    "Never infer fixed=true from build, preview or promotion success. Read get_bug_fix_preview for the latest changeId and publishCommitSha. " +
    "Call only when the user explicitly reports their live-app check. A later rollback or alteration invalidates an earlier confirmation.",
    { id: z.string().uuid(), reportId: z.string().uuid(), changeId: z.string().uuid(), publishCommitSha: z.string().min(1).max(100),
      fixed: z.boolean(), liveAppChecked: z.literal(true) },
    { title: "Record bug fix check", readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    async ({ id, reportId, ...body }) => apiToolResult(await apiFetch(`/api/v1/connected-projects/${id}/bug-reports/${reportId}/fix-verification`,
      { method: "POST", body: JSON.stringify(body) }), toText),
  );

}
