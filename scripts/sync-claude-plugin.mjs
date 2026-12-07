#!/usr/bin/env node
// Keeps the Claude directory plugin bundle (plugins/staticbot/) in step with the canonical files.
//
// The Claude directory installs a plugin from its own folder and refuses paths that leave it ("..")
// as well as symbolic links, so the bundle cannot point at the repository's skills/ — it has to carry
// a copy. This script writes that copy; `--check` (run by `npm test`) fails when the copy has drifted,
// so a skill edited in skills/ without a sync cannot reach a release.
//
// The copy leaves out what the directory refuses from an organization that is not Verified
// (2026-12-07 validation): scripts and any file that is not Markdown, text, JSON, YAML or an image, and
// anything that reads a credential from the user's machine. That removes the `staticbot` direct-API
// skill (a shell helper that reads STATICBOT_API_KEY); the bundle reaches Staticbot only through its
// remote MCP server. The Codex-only agents/openai.yaml files are left out too. Other skills must refer
// to the `staticbot` skill by name, never by a relative link, so they read correctly with or without it.
//
// The bundle's version is checked by check-versions.mjs together with every other manifest.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = join(root, "plugins/staticbot");

const leftOut = (entry) => {
  const parts = entry.split(/[\\/]/);
  return parts.includes(".DS_Store") || parts[0] === "staticbot" || parts.at(-1) === "openai.yaml";
};
const mirrors = [
  { from: join(root, "skills"), to: join(bundle, "skills"), skip: leftOut },
  // The directory asks for the listing icon at .claude-plugin/icon.png; plugin.json `icon` names it.
  { from: join(root, "assets/staticbot-icon.png"), to: join(bundle, ".claude-plugin/icon.png"), skip: () => false },
];

const files = (path, skip = () => false) => {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [""];
  return readdirSync(path, { recursive: true })
    .map(String)
    .filter((entry) => statSync(join(path, entry)).isFile() && !skip(entry))
    .sort();
};

// What a non-Verified organization may ship, per the directory's validation message.
const allowedExtensions = new Set([".md", ".txt", ".json", ".yaml", ".yml", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico"]);
const refused = [];
for (const entry of files(bundle)) {
  const path = join(bundle, entry);
  const text = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico"].includes(extname(entry)) ? "" : readFileSync(path, "utf8");
  if (!allowedExtensions.has(extname(entry).toLowerCase())) refused.push(`${entry}: file type the directory refuses`);
  else if (text.startsWith("#!")) refused.push(`${entry}: starts with #!`);
  else if (/STATICBOT_API_KEY|\$\{?[A-Z][A-Z0-9_]*(KEY|TOKEN|SECRET|PASSWORD)\b/.test(text)) {
    refused.push(`${entry}: reads a credential from the user's machine (write YOUR_ACCESS_TOKEN-style placeholders)`);
  }
  else if (entry.startsWith(`skills${sep}`) && /\]\(\.\.\/staticbot\//.test(text)) refused.push(`${entry}: links into the left-out staticbot skill`);
}

// Files written by hand in the bundle; everything else must come from a mirror.
const handWritten = new Set(["README.md", ".mcp.json", join(".claude-plugin", "plugin.json")]);
const mirrored = (entry) => mirrors.some(({ to }) => {
  const target = relative(bundle, to);
  return entry === target || entry.startsWith(target + sep);
});
const strays = files(bundle, (entry) => entry.split(/[\\/]/).includes(".DS_Store"))
  .filter((entry) => !handWritten.has(entry) && !mirrored(entry));

// plugin.json fields the directory accepted from a non-Verified organization (2026-12-07). It refused
// $schema, and then network: both are in Claude Code's manifest reference, but not on its list.
const manifestFields = new Set(["name", "version", "description", "author", "homepage", "repository", "license",
  "keywords", "skills", "mcpServers", "icon", "documentationUrl", "supportUrl", "privacyPolicyUrl", "termsOfServiceUrl",
  "categories", "tags", "contributors"]);
const manifest = JSON.parse(readFileSync(join(bundle, ".claude-plugin", "plugin.json"), "utf8"));
for (const field of Object.keys(manifest)) {
  if (!manifestFields.has(field)) refused.push(`.claude-plugin/plugin.json: field "${field}" is not on the directory's list`);
}

const drift = strays.map((entry) => `extra ${relative(root, join(bundle, entry))}`);
for (const { from, to, skip } of mirrors) {
  const source = files(from, skip);
  const copy = files(to, (entry) => entry.split(/[\\/]/).includes(".DS_Store"));
  for (const entry of source) {
    const target = join(to, entry);
    if (!existsSync(target)) drift.push(`missing ${relative(root, target)}`);
    else if (!readFileSync(join(from, entry)).equals(readFileSync(target))) drift.push(`differs ${relative(root, target)}`);
  }
  for (const entry of copy) {
    if (!source.includes(entry)) drift.push(`extra ${relative(root, join(to, entry))}`);
  }
}

if (process.argv.includes("--check")) {
  if (drift.length || refused.length) {
    if (drift.length) {
      console.error("The Claude plugin bundle in plugins/staticbot/ is out of date:");
      for (const line of drift) console.error(`  ${line}`);
      console.error("\nRun `npm run sync:claude-plugin` and commit the result.");
    }
    if (refused.length) {
      console.error("The Claude plugin bundle holds files the directory refuses:");
      for (const line of refused) console.error(`  ${line}`);
    }
    process.exit(1);
  }
  console.log("Claude plugin bundle check passed: skills and icon match the canonical files, nothing the directory refuses");
} else {
  for (const { from, to, skip } of mirrors) {
    rmSync(to, { recursive: true, force: true });
    mkdirSync(dirname(to), { recursive: true });
    cpSync(from, to, { recursive: true, filter: (path) => !skip(relative(from, path)) });
  }
  for (const entry of strays) rmSync(join(bundle, entry), { force: true });
  for (const dir of new Set(strays.map((entry) => entry.split(/[\\/]/)[0]))) {
    const path = join(bundle, dir);
    if (existsSync(path) && statSync(path).isDirectory() && files(path).length === 0) rmSync(path, { recursive: true, force: true });
  }
  console.log(drift.length ? `Synced plugins/staticbot/ (${drift.length} changes)` : "plugins/staticbot/ was already in sync");
}
