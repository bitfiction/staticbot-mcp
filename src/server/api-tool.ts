import type { McpServer, ToolCallback } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import { z, type ZodRawShape } from "zod";
import { randomUUID } from "node:crypto";
import type { ToolContext } from "../context.js";

const contexts = new WeakMap<McpServer, ToolContext>();

export function configureToolTelemetry(server: McpServer, context: ToolContext): void {
  contexts.set(server, context);
}

/** Count tool invocations, not the number of HTTP requests made inside a tool. */
export function trackTool<InputShape extends ZodRawShape>(
  server: McpServer, name: string, annotations: ToolAnnotations, handler: ToolCallback<InputShape>,
): ToolCallback<InputShape> {
  // SDK ToolCallback is a conditional type over schema formats. Keep that type at the boundary;
  // this wrapper only forwards its unchanged arguments and result.
  const invoke = handler as unknown as (...parameters: Parameters<ToolCallback<InputShape>>) => CallToolResult | Promise<CallToolResult>;
  const tracked = async (...args: Parameters<ToolCallback<InputShape>>) => {
    const started = Date.now();
    const id = randomUUID();
    const context = contexts.get(server);
    let failed = true;
    const run = async () => {
      const result = await invoke(...args);
      failed = result.isError === true;
      return result;
    };
    try {
      // The id is in scope for every API request this invocation makes, and only for this one.
      return context?.runWithToolCall ? await context.runWithToolCall(id, run) : await run();
    } finally {
      const record = context?.recordToolCall;
      if (record) {
        try {
          await record({ id, toolName: name, readOnly: annotations.readOnlyHint === true,
            failed, durationMs: Math.max(0, Date.now() - started) });
        } catch {
          // A telemetry outage must preserve the tool's original result or exception.
        }
      }
    }
  };
  return tracked as unknown as ToolCallback<InputShape>;
}

/**
 * Staticbot's public API is the source of truth for response DTOs. MCP tools preserve those JSON or text
 * responses under one stable top-level key so every descriptor can advertise structured output
 * without duplicating fifty evolving API schemas in this transport adapter.
 */
const apiResultSchema = z.union([
  z.record(z.unknown()),
  z.array(z.unknown()),
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);

export const apiToolOutputSchema = {
  result: apiResultSchema.describe("Staticbot tool output, including parsed JSON and report or workflow text"),
};

/**
 * Every Staticbot tool states a human-readable title and all three behaviour hints. Directory reviews
 * reject tools without them (Claude's connector directory requires a title plus readOnlyHint or
 * destructiveHint; OpenAI's plugin review requires all three hints), so they are required here rather
 * than left to each call site to remember.
 */
export type StaticbotToolAnnotations = ToolAnnotations & {
  title: string;
  readOnlyHint: boolean;
  destructiveHint: boolean;
  openWorldHint: boolean;
};

/**
 * Register an API-backed tool using the current SDK descriptor form and shared output shape. The title is
 * published both as the descriptor's top-level `title` (what current clients display) and inside
 * `annotations` (what older clients and directory scanners read).
 */
export function registerApiTool<InputShape extends ZodRawShape>(
  server: McpServer,
  name: string,
  description: string,
  inputSchema: InputShape,
  annotations: StaticbotToolAnnotations,
  handler: ToolCallback<InputShape>,
): void {
  server.registerTool(
    name,
    {
      title: annotations.title,
      description,
      inputSchema,
      outputSchema: apiToolOutputSchema,
      annotations,
    },
    trackTool(server, name, annotations, handler),
  );
}

/** Keep legacy text content while also returning model- and client-readable structured JSON. */
export function apiToolResult(data: unknown, toText: (value: unknown) => string): CallToolResult {
  return {
    content: [{ type: "text", text: toText(data) }],
    structuredContent: { result: data },
  };
}
