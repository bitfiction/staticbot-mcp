#!/usr/bin/env node
// Keeps the Mistral plugin bundle (plugins/mistral/) in step with the canonical files.
//
// Vibe loads each plugin from its own folder, so the bundle carries a copy
// of the skills and the icon. This script writes that copy; `--check` (run by `npm test`) fails when
// the copy has drifted, so a skill edited in skills/ without a sync cannot reach a release.
//
// The bundle's version is checked by check-versions.mjs together with every other manifest.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = join(root, "plugins/mistral");

const leftOut = (entry) => {
  const parts = entry.split(/[\\/]/);
  return parts.includes(".DS_Store") || parts[0] === "staticbot" || parts.at(-1) === "openai.yaml";
};
const asIs = (entry, bytes) => bytes;
const mirrors = [
  { from: join(root, "skills"), to: join(bundle, "skills"), skip: leftOut, transform: asIs },
  { from: join(root, "assets/staticbot-icon.png"), to: join(bundle, "assets/staticbot-icon.png"), skip: () => false, transform: asIs },
];

const files = (path, skip = () => false) => {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [""];
  return readdirSync(path, { recursive: true })
    .map(String)
    .filter((entry) => statSync(join(path, entry)).isFile() && !skip(entry))
    .sort();
};

// Root files outside the skills and icon mirrors.
const handWritten = new Set(["README.md", "mcp.json", "plugin.json"]);
// Vibe ignores a hidden .mcp.json and rejects unknown top-level keys.
const serverPath = join(bundle, "mcp.json");
const serverConfig = JSON.stringify({
  $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
  mcpServers: {
    staticbot: {
      type: "streamable-http",
      url: "https://mcp.staticbot.dev/mcp",
    },
  },
}, null, 2) + "\n";
const mirrored = (entry) => mirrors.some(({ to }) => {
  const target = relative(bundle, to);
  return entry === target || entry.startsWith(target + sep);
});
const strays = files(bundle, (entry) => entry.split(/[\\/]/).includes(".DS_Store"))
  .filter((entry) => !handWritten.has(entry) && !mirrored(entry));

const drift = strays.map((entry) => `extra ${relative(root, join(bundle, entry))}`);
if (!existsSync(serverPath) || readFileSync(serverPath, "utf8") !== serverConfig) {
  drift.push("missing or incorrect plugins/mistral/mcp.json");
}
for (const { from, to, skip, transform } of mirrors) {
  const source = files(from, skip);
  const copy = files(to, (entry) => entry.split(/[\\/]/).includes(".DS_Store"));
  for (const entry of source) {
    const target = join(to, entry);
    if (!existsSync(target)) drift.push(`missing ${relative(root, target)}`);
    else if (!transform(entry, readFileSync(join(from, entry))).equals(readFileSync(target))) drift.push(`differs ${relative(root, target)}`);
  }
  for (const entry of copy) {
    if (!source.includes(entry)) drift.push(`extra ${relative(root, join(to, entry))}`);
  }
}

if (process.argv.includes("--check")) {
  if (drift.length) {
    console.error("The Mistral plugin bundle in plugins/mistral/ is out of date:");
    for (const line of drift) console.error(`  ${line}`);
    console.error("\nRun `npm run sync:mistral-plugin` and commit the result.");
    process.exit(1);
  }
  console.log("Mistral plugin bundle check passed: server configuration, skills and icon match");
} else {
  mkdirSync(bundle, { recursive: true });
  writeFileSync(serverPath, serverConfig);
  for (const { from, to, skip, transform } of mirrors) {
    rmSync(to, { recursive: true, force: true });
    for (const entry of files(from, skip)) {
      const target = join(to, entry);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, transform(entry, readFileSync(join(from, entry))));
    }
  }
  for (const entry of strays) rmSync(join(bundle, entry), { force: true });
  for (const dir of new Set(strays.map((entry) => entry.split(/[\\/]/)[0]))) {
    const path = join(bundle, dir);
    if (existsSync(path) && statSync(path).isDirectory() && files(path).length === 0) rmSync(path, { recursive: true, force: true });
  }
  console.log(drift.length ? `Synced plugins/mistral/ (${drift.length} changes)` : "plugins/mistral/ was already in sync");
}
