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
// The directory's review (2026-12-10) also matches words in every file: install, download and shell
// commands, package managers, $VARIABLES, settings and agent file names, hook names, --options,
// character codes, address-like code, web addresses and email addresses (allowed only in README.md and
// in plugin.json / .mcp.json link fields), and links that are not plain [text](target). Skills name
// other skills instead of linking into their folders, and point at the dashboard links the tools
// return instead of hardcoding addresses. Lines only Codex and the root plugin need, such as the
// direct-API fallback and the setup guides for other assistants, sit in a Markdown skill between
//   <!-- claude-plugin: omit -->
//   <!-- claude-plugin: end -->
// (each on its own line); the copy leaves out both markers and everything between them.
//
// The 1.8.11 review (2026-12-13) refused the version for the code blocks in two skill files that had
// not changed since 1.8.10: an update that changes any text of a plugin holding a code block is not
// accepted automatically. The bundle therefore holds no code block at all; a skill describes in words
// what the code does, and the exact code for Codex and the root plugin sits in an omit block.
//
// The bundle's version is checked by check-versions.mjs together with every other manifest.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = join(root, "plugins/staticbot");

const leftOut = (entry) => {
  const parts = entry.split(/[\\/]/);
  return parts.includes(".DS_Store") || parts[0] === "staticbot" || parts.at(-1) === "openai.yaml";
};
const OMIT_START = "<!-- claude-plugin: omit -->";
const OMIT_END = "<!-- claude-plugin: end -->";
// The bundle's copy of a canonical file: a Markdown file loses its omit blocks, anything else is copied as it is.
const forClaude = (entry, bytes) => {
  if (extname(entry) !== ".md") return bytes;
  const kept = [];
  let omitting = false;
  for (const line of bytes.toString("utf8").split("\n")) {
    if (line.trim() === OMIT_START) {
      if (omitting) throw new Error(`skills/${entry}: ${OMIT_START} inside another omit block`);
      omitting = true;
    } else if (line.trim() === OMIT_END) {
      if (!omitting) throw new Error(`skills/${entry}: ${OMIT_END} without ${OMIT_START}`);
      omitting = false;
    } else if (!omitting) kept.push(line);
  }
  if (omitting) throw new Error(`skills/${entry}: ${OMIT_START} without ${OMIT_END}`);
  return Buffer.from(kept.join("\n"), "utf8");
};
const asIs = (entry, bytes) => bytes;
const mirrors = [
  { from: join(root, "skills"), to: join(bundle, "skills"), skip: leftOut, transform: forClaude },
  // The directory asks for the listing icon at .claude-plugin/icon.png; plugin.json `icon` names it.
  { from: join(root, "assets/staticbot-icon.png"), to: join(bundle, ".claude-plugin/icon.png"), skip: () => false, transform: asIs },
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
}

// What the directory's word check flags (see the top of this file). Each rule says whether README.md
// may hold it: web and email addresses may stay there, nothing else may.
const flagged = [
  // Checked on the text outside [text](target) links, which the 1.8.9 review passed with .md targets. A
  // file name in prose is checked too: the same review flagged `staticbot-live-migration.md`, read as
  // a domain under .md (Moldova).
  { re: /https?:\/\/|\bmailto:|\b[\w-]+(?:\.[\w-]+)*\.(?:com|dev|app|io|net|org|ai|co|sh|md|me|ly|so|to|gg|tv|us|uk|de|cz|eu|info|xyz|cloud|site|page|run|tech|link|live)\b/i,
    what: "a web address, bare domain or file name that reads as one", readme: true, prose: true },
  { re: /\b[\w.+-]+@[\w-]+\.[a-z]/i, what: "an email address", readme: true },
  { re: /\binstall|\bdownload/i, what: "an install or download word" },
  { re: /\b(?:curl|wget|dig|npm|npx|pnpm|yarn|pip|brew)\b|^```(?:bash|sh|shell|zsh|console)\b/m, what: "a shell command or package manager" },
  { re: /\.mcp\.json|settings(?:\.local)?\.json|\.env\b|\bCLAUDE\.md|\bAGENTS\.md|\b(?:SessionStart|SessionEnd|PreToolUse|PostToolUse|UserPromptSubmit|SubagentStop|PreCompact)\b/,
    what: "a settings or agent file name, or a hook name" },
  { re: /\$\{?[A-Za-z_]/, what: "a shell or user_config variable" },
  { re: /--[a-z]/, what: "something that reads as a --option" },
  { re: /&#?\w+;/, what: "a character code" },
  { re: /\b(?:window|document|location|process|Deno)\.\w|\bimport\.meta\b/, what: "code that reads as an address" },
  { re: /\]\([^)]*\s[^)]*\)|\]\(</, what: "a link that is not plain [text](target)" },
  { re: /^\s*(?:```|~~~)/m, what: "a code block (describe it in words; keep the code in an omit block)" },
];
const lineOf = (text, index) => text.slice(0, index).split("\n").length;
for (const entry of files(bundle)) {
  if (extname(entry) !== ".md") continue;
  const text = readFileSync(join(bundle, entry), "utf8");
  const prose = text.replace(/\[[^\]\n]*\]\([^)\n]*\)/g, (link) => " ".repeat(link.length));
  for (const { re, what, readme, prose: outsideLinks } of flagged) {
    if (entry === "README.md" && readme) continue;
    const match = re.exec(outsideLinks ? prose : text);
    if (match) refused.push(`${entry}:${lineOf(text, match.index)}: ${what} ("${match[0].trim()}")`);
  }
  if (text.includes(OMIT_START) || text.includes(OMIT_END)) refused.push(`${entry}: still holds a claude-plugin omit marker`);
  if (!entry.startsWith(`skills${sep}`)) continue;
  // A skill links only inside its own folder; another skill is named, not linked (the left-out
  // staticbot skill included).
  const skill = entry.split(sep).slice(0, 2).join(sep);
  for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = match[1].split("#")[0];
    if (!target || /^[a-z]+:/i.test(target)) continue;
    if (!join(dirname(entry), target).startsWith(skill + sep)) {
      refused.push(`${entry}:${lineOf(text, match.index)}: links outside its skill (${match[1]}); name the skill instead`);
    }
  }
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
  console.log(drift.length ? `Synced plugins/staticbot/ (${drift.length} changes)` : "plugins/staticbot/ was already in sync");
}
