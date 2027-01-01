import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import { SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/sdk/types.js";

import { SERVER_VERSION } from "../server/create-server.js";

/**
 * The public MCP Server Card (SEP-2127): who this server is and where to connect, readable before
 * connecting. Public by design, so it names nothing that isn't already in server.json or the docs,
 * and it lists no tools: those stay behind sign-in, in tools/list.
 *
 * name, title, description and repository repeat server.json, which the image doesn't ship.
 * scripts/check-hosted-discovery.mjs fails when they differ.
 */
export function buildServerCard(mcpResource: string) {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
    name: "io.github.bitfiction/staticbot",
    title: "Staticbot",
    version: SERVER_VERSION,
    description: "Deploy websites, migrate app backends, and run continuous sync with explicit approval gates.",
    websiteUrl: "https://www.staticbot.dev/platform/mcp-server",
    repository: { url: "https://github.com/bitfiction/staticbot-mcp", source: "github" },
    remotes: [
      {
        type: "streamable-http",
        url: mcpResource,
        supportedProtocolVersions: [...SUPPORTED_PROTOCOL_VERSIONS],
      },
    ],
  };
}

/** Answers GET, HEAD and the CORS preflight. Returns false for any other method. */
export function createServerCardHandler(mcpResource: string) {
  const body = JSON.stringify(buildServerCard(mcpResource));
  const etag = `"${createHash("sha256").update(body).digest("hex").slice(0, 32)}"`;
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET",
    "Access-Control-Allow-Headers": "Content-Type, If-None-Match",
    "Access-Control-Expose-Headers": "ETag",
  };

  return (req: IncomingMessage, res: ServerResponse): boolean => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, cors).end();
      return true;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      return false;
    }
    const headers = { ...cors, ETag: etag, "Cache-Control": "public, max-age=3600" };
    const known = (req.headers["if-none-match"] ?? "").split(",").map((tag) => tag.trim().replace(/^W\//, ""));
    if (known.includes(etag) || known.includes("*")) {
      res.writeHead(304, headers).end();
      return true;
    }
    res.writeHead(200, { ...headers, "Content-Type": "application/mcp-server-card+json" });
    res.end(req.method === "HEAD" ? undefined : body);
    return true;
  };
}
