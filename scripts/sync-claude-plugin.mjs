#!/usr/bin/env node
// Keeps the Claude directory plugin bundle (plugins/staticbot/) in step with the canonical files.
//
// The Claude directory installs a plugin from its own folder and refuses paths that leave it ("..")
// as well as symbolic links, so the bundle cannot point at the repository's skills/ — it has to carry
// a copy. This script writes that copy; `--check` (run by `npm test`) fails when the copy has drifted,
// so a skill edited in skills/ without a sync cannot reach a release.
//
// The bundle's version is checked by check-versions.mjs together with every other manifest.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = join(root, "plugins/staticbot");
const mirrors = [
  { from: join(root, "skills"), to: join(bundle, "skills") },
  { from: join(root, "assets/staticbot-icon.png"), to: join(bundle, "assets/staticbot-icon.png") },
];

const files = (path) => {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [""];
  return readdirSync(path, { recursive: true })
    .map(String)
    .filter((entry) => statSync(join(path, entry)).isFile() && !entry.split(/[\\/]/).includes(".DS_Store"))
    .sort();
};

const drift = [];
for (const { from, to } of mirrors) {
  const source = files(from);
  const copy = files(to);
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
  if (drift.length) {
    console.error("The Claude plugin bundle in plugins/staticbot/ is out of date:");
    for (const line of drift) console.error(`  ${line}`);
    console.error("\nRun `npm run sync:claude-plugin` and commit the result.");
    process.exit(1);
  }
  console.log("Claude plugin bundle check passed: skills and icon match the canonical files");
} else {
  for (const { from, to } of mirrors) {
    rmSync(to, { recursive: true, force: true });
    cpSync(from, to, { recursive: true, filter: (path) => !path.endsWith(".DS_Store") });
  }
  console.log(drift.length ? `Synced plugins/staticbot/ (${drift.length} changes)` : "plugins/staticbot/ was already in sync");
}
