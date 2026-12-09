import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
assert.equal(process.argv.length, 2, "this builder accepts no arguments");
const readJson = async (name) => JSON.parse(await readFile(path.join(root, name), "utf8"));
const [source, submission, mcp, pkg] = await Promise.all([
  readJson(".codex-plugin/plugin.json"),
  readJson("chatgpt-app-submission.json"),
  readJson("submission/mcp.json"),
  readJson("package.json"),
]);
assert.equal(source.version, pkg.version, "plugin and npm versions must match");
assert.equal(submission.test_cases.length, 5);
assert.equal(submission.negative_test_cases.length, 3);
const server = mcp.mcpServers.staticbot;
assert.equal(server.type, "streamable-http");
assert.equal(server.url, "https://mcp.staticbot.dev/mcp");
assert.equal(server.extensions["com.openai"].auth.client.tokenEndpointAuthMethod, "none");
assert(!Object.hasOwn(server, "command") && !Object.hasOwn(server, "headers"),
  "remote submission must not launch a local process or send fixed credentials");

const convertCase = ({ description, user_prompt, tools_triggered, expected_output,
  file_attachment_urls, expected_output_url }) => ({
  description,
  prompt: user_prompt,
  ...(tools_triggered ? { tools_triggered } : {}),
  expected_behavior: expected_output,
  ...(file_attachment_urls ? { file_attachment_urls } : {}),
  ...(expected_output_url ? { expected_output_url } : {}),
});
for (const test of submission.test_cases) {
  for (const name of test.tools_triggered.split(",").map((name) => name.trim())) {
    assert(Object.hasOwn(submission.tools, name), `unknown review test tool: ${name}`);
  }
}
const { skills, mcpServers, interface: listing, ...metadata } = source;
const directoryListing = {
  ...listing,
  category: "Developer Tools",
  longDescription: submission.app_info.description,
  websiteURL: source.homepage,
};
for (const field of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) {
  const value = directoryListing[field];
  const url = new URL(value);
  assert(url.protocol === "https:" && !url.username && !url.password && value.length <= 1_024,
    `${field} must be a public HTTPS URL`);
}
assert(directoryListing.longDescription.trim() && directoryListing.longDescription.length <= 4_000,
  "longDescription must fit 4,000 characters");
const icon = "assets/staticbot-icon.png";
for (const field of ["logo", "composerIcon"]) {
  assert.equal(listing[field], `./${icon}`, `${field} must reference the packaged app icon`);
}
const manifest = {
  $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  ...metadata,
  extensions: {
    "com.openai": {
      interface: directoryListing,
      review: {
        prompts: submission.test_cases.map(({ user_prompt }) => user_prompt),
        commerce_description: "Optional AI bug diagnosis, merge help, and repair previews can spend Staticbot credits with user approval. Provisioning can incur charges on connected cloud accounts. Subscription and credit purchases are managed through Staticbot billing.",
        test_cases: {
          positive: submission.test_cases.map(convertCase),
          negative: submission.negative_test_cases.map(({ description, user_prompt, expected_output }) => ({
            description: `${description} ${expected_output}`,
            prompt: user_prompt,
          })),
        },
      },
      publication: {
        release_notes: "This version includes guided migration, workspace domain lookup, reviewed bug reports and repair previews, sync approvals tied to the exact reviewed run, and confirmed restoration of earlier backend functions. The listing explains publishing, data changes, access changes and costs. The review cases cover template discovery, deployment and DNS inspection, migration plan review, a confirmed preview build and public website analysis.",
      },
    },
  },
};

// Only tracked skills and an explicit file allowlist enter the public ZIP.
const skillFiles = execFileSync("git", ["ls-files", "-z", "--", "skills/"], { cwd: root })
  .toString().split("\0").filter(Boolean);
assert(skillFiles.some((name) => name.endsWith("/SKILL.md")), "no tracked skills found");
const packagedFiles = ["LICENSE", icon, ...skillFiles];
const outputDir = path.join(root, "artifacts/chatgpt");
const archive = path.join(outputDir, `staticbot-${pkg.version}.zip`);
const staging = await mkdtemp(path.join(tmpdir(), "staticbot-submission-"));
try {
  await mkdir(outputDir, { recursive: true });
  for (const name of packagedFiles) {
    assert(!path.isAbsolute(name) && !name.split("/").includes(".."));
    const target = path.join(staging, name);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(path.join(root, name), target);
  }
  const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
  await writeFile(path.join(staging, "plugin.json"), json(manifest));
  await writeFile(path.join(staging, "mcp.json"), json(mcp));
  await rm(archive, { force: true });
  execFileSync("zip", ["-q", "-X", archive, "plugin.json", "mcp.json", ...packagedFiles],
    { cwd: staging });
  console.log(`Remote OAuth draft ZIP: ${archive}`);
  const skillCount = skillFiles.filter((name) => name.endsWith("/SKILL.md")).length;
  console.log(`Includes ${skillCount} skills and 5 positive / 3 negative draft cases.`);
  console.log("Reviewer fixtures, video, and live tool scan still need verification.");
} finally {
  await rm(staging, { recursive: true, force: true });
}
