import { AsyncLocalStorage } from "node:async_hooks";

import { parseApiResponse, toText, type ApiRequestOptions, type ToolContext } from "../context.js";
import { collectSecretValues, logEvent, redact, scrubSecrets } from "../log.js";
import type { HostedConfig } from "./config.js";
import type { Actor } from "./token-verifier.js";

/**
 * Tool arguments arrive as the JSON string the SDK built from the validated input schema.
 *
 * Returns undefined rather than throwing: an unparseable body means we lose the argument log for
 * that call, which must never be a reason the call itself fails.
 */
function parseJsonBody(body: BodyInit | null | undefined): unknown {
  if (typeof body !== "string") {
    return undefined;
  }
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

/** Headers Staticbot reads to learn who the service is acting for. Must match McpDelegatedAuthenticationFilter. */
const ACTOR_SUBJECT = "X-Staticbot-Actor-Subject";
const ACTOR_USERNAME = "X-Staticbot-Actor-Username";
const ACTOR_EMAIL = "X-Staticbot-Actor-Email";
const ACTOR_SCOPES = "X-Staticbot-Actor-Scopes";
const ACTOR_IDP = "X-Staticbot-Actor-Idp";
const MCP_OAUTH_CLIENT_ID = "X-Staticbot-Mcp-OAuth-Client-Id";
/** Must match McpClientConnectionProtocol.MCP_TOOL_CALL_ID_HEADER. */
const MCP_TOOL_CALL_ID = "X-Staticbot-Mcp-Tool-Call-Id";

/**
 * The id of the tool invocation currently in scope. Async-local rather than a variable on the
 * context because one batched JSON-RPC request can dispatch several tool calls concurrently through
 * the same context, and each must keep its own id.
 */
const toolCallScope = new AsyncLocalStorage<string>();

export interface McpClientInfo {
  name: string;
  version: string;
}

function delegatedHeaders(actor: Actor): Record<string, string> {
  return {
    [ACTOR_SUBJECT]: actor.subject,
    [ACTOR_USERNAME]: actor.username,
    [ACTOR_EMAIL]: actor.email,
    [ACTOR_SCOPES]: actor.scopes.join(" "),
    [MCP_OAUTH_CLIENT_ID]: actor.oauthClientId,
    ...(actor.identityProvider ? { [ACTOR_IDP]: actor.identityProvider } : {}),
  };
}

/**
 * A `ToolContext` scoped to one request and one user.
 *
 * Built per request on purpose. The stdio server can hold a single credential for its lifetime
 * because it serves one user; here a credential that outlived its request would be a credential
 * available to the next user's tools.
 */
export function createDelegatedContext(
  config: HostedConfig,
  actor: Actor,
  serviceToken: () => Promise<string>,
): ToolContext {
  return {
    toText,
    runWithToolCall<T>(id: string, run: () => Promise<T>): Promise<T> {
      return toolCallScope.run(id, run);
    },
    async recordToolCall(call): Promise<void> {
      // Separate endpoint, so recording telemetry never recursively records an API-backed call.
      const controller = new AbortController();
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          (async () => {
            const token = await serviceToken();
            // Token refresh may finish after our deadline; never start a late telemetry request.
            controller.signal.throwIfAborted();
            const response = await fetch(`${config.apiUrl}/api/v1/mcp/tool-calls`, {
              method: "POST",
              signal: controller.signal,
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
                ...delegatedHeaders(actor),
              },
              body: JSON.stringify(call),
            });
            if (!response.ok) {
              // Never log a response body or credentials.
              logEvent("mcp.tool_telemetry_failed", { status: response.status }, "warn");
            }
            await response.body?.cancel();
          })(),
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => {
              controller.abort();
              reject(new Error("Telemetry deadline exceeded"));
            }, 2000);
          }),
        ]);
      } catch {
        logEvent("mcp.tool_telemetry_failed", {
          reason: controller.signal.aborted ? "timeout" : "request_failed",
        }, "warn");
      } finally {
        clearTimeout(timeout);
      }
    },
    async apiFetch(path: string, options: ApiRequestOptions = {}): Promise<unknown> {
      const { responseType = "json", ...requestOptions } = options;
      const method = options.method ?? "GET";
      const startedAt = Date.now();
      const toolCallId = toolCallScope.getStore();

      // The argument object is the only record of what the customer's agent asked for, and every
      // tool reaches the API through here — so this single line covers
      // the whole surface without touching a single tool definition.
      const requestArgs = parseJsonBody(options.body);
      const secrets = collectSecretValues(requestArgs);

      const logCall = (
        outcome: "ok" | "error",
        status: number | null,
        detail: Record<string, unknown>,
      ): void => {
        logEvent(
          "mcp.tool",
          {
            actor: actor.email,
            oauthClientId: actor.oauthClientId,
            method,
            path,
            status,
            outcome,
            durationMs: Date.now() - startedAt,
            ...(requestArgs === undefined ? {} : { args: redact(requestArgs) }),
            ...detail,
          },
          outcome === "ok" ? "info" : "warn",
        );
      };

      let res: Response;
      try {
        res = await fetch(`${config.apiUrl}${path}`, {
          ...requestOptions,
          headers: {
            "Authorization": `Bearer ${await serviceToken()}`,
            "Content-Type": "application/json",
            ...delegatedHeaders(actor),
            // After the actor headers, before the tool's own: a tool may override anything it must.
            ...(toolCallId === undefined ? {} : { [MCP_TOOL_CALL_ID]: toolCallId }),
            ...(options.headers ?? {}),
          },
        });
      } catch (error) {
        // A transport failure never reaches the !res.ok branch, so without this the one class of
        // failure that is invisible to Staticbot's own logs would also be invisible here.
        logCall("error", null, { error: scrubSecrets((error as Error).message, secrets) });
        throw error;
      }

      const text = await res.text();

      if (!res.ok) {
        // Staticbot answers 403 with a reason ("Delegated scope 'staticbot:write' required",
        // "Unknown Staticbot account for the asserted actor"). Surface it verbatim: the model can act
        // on that, where a bare status code just produces a retry loop.
        //
        // Scrubbed first, because "verbatim" includes any secret the API quoted back: Staticbot's
        // validation errors echo the offending value into the reason string, and this server does
        // not write those bodies.
        const message = scrubSecrets(`HTTP ${res.status} ${res.statusText}: ${text}`, secrets);
        logCall("error", res.status, { error: message });
        throw new Error(message);
      }

      // The response body is deliberately not logged. download_package returns the migration
      // package password and its tool description promises the customer it is "shown only here,
      // never logged" — a promise a blanket success-body log would break. Error bodies above are a
      // different matter: the password only ever arrives with a 200.
      logCall("ok", res.status, { responseBytes: text.length });

      return parseApiResponse(text, responseType);
    },
  };
}

/**
 * Persists one successful MCP initialization in Staticbot's own database.
 *
 * `oauthClientId` is authenticated provenance from the access token. `clientInfo` is deliberately
 * stored as a human-readable claim: MCP requires it during initialize, but does not authenticate it.
 */
export async function recordClientConnection(
  config: HostedConfig,
  actor: Actor,
  serviceToken: () => Promise<string>,
  clientInfo: McpClientInfo,
): Promise<void> {
  const res = await fetch(`${config.apiUrl}/api/v1/mcp/client-connections`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${await serviceToken()}`,
      "Content-Type": "application/json",
      ...delegatedHeaders(actor),
    },
    body: JSON.stringify({ clientName: clientInfo.name, clientVersion: clientInfo.version }),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}: ${await res.text()}`);
  }
}
