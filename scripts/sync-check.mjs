#!/usr/bin/env node
/**
 * QuickShop-Hikari Documentation Sync & Drift Checker
 *
 * Compares QuickShop-Hikari plugin source against Docusaurus reference files:
 *   1. config.yml               <-> src/components/ReferenceBrowser/config.json
 *   2. SimpleCommandManager     <-> src/components/ReferenceBrowser/commands.json
 *   3. plugin.yml permissions   <-> src/components/PermissionsReference/permissions.json
 *   4. .changelog/*.md          <-> docs/changelogs/*.md
 *
 * Usage:
 *   node scripts/sync-check.mjs --repo <path-to-QuickShop-Hikari> [--sync]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const args = { repo: path.resolve(DOCS_ROOT, "../QuickShop-Hikari"), sync: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--repo" && argv[i + 1]) {
      args.repo = path.resolve(argv[++i]);
    } else if (argv[i] === "--sync") {
      args.sync = true;
    }
  }
  return args;
}

function extractConfigYmlKeys(ymlText) {
  const lines = ymlText.split(/\r?\n/);
  const stack = [];
  const keys = new Set();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(#|$|-\s)/.test(line)) continue;
    const match = line.match(/^(\s*)([A-Za-z0-9_.-]+)\s*:(.*)$/);
    if (!match) continue;
    const indent = match[1].length;
    const key = match[2];
    const val = match[3].trim();
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }
    stack.push({ indent, key });
    const fullPath = stack.map((x) => x.key).join(".");
    const nextIsList = i + 1 < lines.length && /^\s*-\s/.test(lines[i + 1]);
    if ((val !== "" && !val.startsWith("#")) || nextIsList) {
      keys.add(fullPath);
    }
  }
  keys.delete("config-version");
  return keys;
}

function extractCommands(scmText) {
  const cmds = new Set();
  const re = /\.prefix\("([^"]+)"\)/g;
  let m;
  while ((m = re.exec(scmText)) !== null) {
    const name = m[1];
    if (!name.startsWith("silent")) {
      cmds.add(name);
    }
  }
  return cmds;
}

function extractPluginYmlPerms(ymlText) {
  const lines = ymlText.split(/\r?\n/);
  const perms = new Set();
  let inPerms = false;
  for (const line of lines) {
    if (/^permissions:\s*$/.test(line)) {
      inPerms = true;
      continue;
    }
    if (inPerms && /^\S/.test(line)) break;
    if (inPerms) {
      const m = line.match(/^  (quickshop\.[A-Za-z0-9_.*-]+):/);
      if (m) perms.add(m[1]);
    }
  }
  return perms;
}

function writeGitHubSummary(sections, totalDrift) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;

  const lines = [
    "## QuickShop-Hikari Documentation Sync Check",
    "",
    totalDrift > 0
      ? `> [!WARNING]\n> **Documentation drift detected (${totalDrift} item${totalDrift === 1 ? "" : "s"}).**\n> Exit code \`1\` is intentional to flag drift — it is **not** a script crash or CI failure.`
      : "> [!NOTE]\n> All documentation reference files match upstream QuickShop-Hikari.",
    "",
    "| Check | Status | Details |",
    "| --- | --- | --- |",
  ];

  for (const s of sections) {
    const status = s.drifts.length === 0 ? "✅ Up to date" : `⚠️ ${s.drifts.length} drift item(s)`;
    lines.push(`| \`${s.name}\` | ${status} | ${s.summary} |`);
  }

  const drifted = sections.filter((s) => s.drifts.length > 0);
  if (drifted.length > 0) {
    lines.push("", "### Drift Details", "");
    for (const s of drifted) {
      lines.push(`<details><summary><strong>${s.name}</strong> (${s.drifts.length})</summary>`, "", "```diff");
      lines.push(...s.drifts);
      lines.push("```", "", "</details>", "");
    }
    lines.push(
      "### How to Resolve",
      "- Update `config.json`, `commands.json`, or `permissions.json` to match upstream `QuickShop-Hikari`.",
      "- For missing changelogs, run `node scripts/sync-check.mjs --repo <path> --sync` locally or re-run this workflow via **Run workflow** with `sync_changelogs: true`."
    );
  }

  fs.appendFileSync(summaryPath, `${lines.join("\n")}\n`, "utf8");
}

function main() {
  const { repo, sync } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(repo)) {
    console.error(`[ERROR] QuickShop-Hikari repo not found at: ${repo}`);
    process.exit(2);
  }

  const sections = [];

  // 1. config.yml <-> config.json
  const configYmlPath = path.join(repo, "quickshop-bukkit/src/main/resources/config.yml");
  const configJsonPath = path.join(DOCS_ROOT, "src/components/ReferenceBrowser/config.json");
  const ymlKeys = extractConfigYmlKeys(fs.readFileSync(configYmlPath, "utf8"));
  const docCfg = JSON.parse(fs.readFileSync(configJsonPath, "utf8"));
  const docCfgKeys = new Set(docCfg.map((x) => x.key));

  const missingCfg = [...ymlKeys].filter((k) => !docCfgKeys.has(k)).sort();
  const staleCfg = [...docCfgKeys].filter((k) => !ymlKeys.has(k)).sort();
  const cfgDrifts = [
    ...missingCfg.map((k) => `+ Missing in config.json: ${k}`),
    ...staleCfg.map((k) => `- Removed from config.yml: ${k}`),
  ];
  sections.push({
    name: "config.json vs config.yml",
    drifts: cfgDrifts,
    summary: cfgDrifts.length
      ? `${missingCfg.length} missing, ${staleCfg.length} removed`
      : `${docCfgKeys.size} keys matched`,
  });
  if (cfgDrifts.length) {
    console.error("\n[DRIFT] config.json vs config.yml:");
    cfgDrifts.forEach((line) => console.error(`  ${line}`));
  } else {
    console.log(`[OK] config.json (${docCfgKeys.size} keys) matches config.yml`);
  }

  // 2. SimpleCommandManager.java <-> commands.json
  const scmPath = path.join(
    repo,
    "quickshop-bukkit/src/main/java/com/ghostchu/quickshop/command/SimpleCommandManager.java"
  );
  const commandsJsonPath = path.join(DOCS_ROOT, "src/components/ReferenceBrowser/commands.json");
  const codeCmds = extractCommands(fs.readFileSync(scmPath, "utf8"));
  const docCmds = JSON.parse(fs.readFileSync(commandsJsonPath, "utf8"));
  const docCmdNames = new Set(docCmds.map((x) => x.name));

  const missingCmds = [...codeCmds].filter((c) => !docCmdNames.has(c)).sort();
  const staleCmds = [...docCmdNames].filter((c) => !codeCmds.has(c)).sort();
  const cmdDrifts = [
    ...missingCmds.map((c) => `+ Missing in commands.json: ${c}`),
    ...staleCmds.map((c) => `- Not registered in SimpleCommandManager: ${c}`),
  ];
  sections.push({
    name: "commands.json vs SimpleCommandManager.java",
    drifts: cmdDrifts,
    summary: cmdDrifts.length
      ? `${missingCmds.length} missing, ${staleCmds.length} unregistered`
      : `${docCmdNames.size} commands matched`,
  });
  if (cmdDrifts.length) {
    console.error("\n[DRIFT] commands.json vs SimpleCommandManager.java:");
    cmdDrifts.forEach((line) => console.error(`  ${line}`));
  } else {
    console.log(`[OK] commands.json (${docCmdNames.size} commands) matches SimpleCommandManager.java`);
  }

  // 3. plugin.yml <-> permissions.json
  const pluginYmlPath = path.join(repo, "quickshop-bukkit/src/main/resources/plugin.yml");
  const permsJsonPath = path.join(DOCS_ROOT, "src/components/PermissionsReference/permissions.json");
  const ymlPerms = extractPluginYmlPerms(fs.readFileSync(pluginYmlPath, "utf8"));
  const docPerms = JSON.parse(fs.readFileSync(permsJsonPath, "utf8"));
  const docPermNodes = new Set(docPerms.map((x) => x.node));

  const missingPerms = [...ymlPerms].filter((p) => !docPermNodes.has(p)).sort();
  const stalePerms = docPerms
    .filter((x) => x.sourceType === "plugin.yml" && !x.node.includes("<") && !ymlPerms.has(x.node))
    .map((x) => x.node)
    .sort();
  const permDrifts = [
    ...missingPerms.map((p) => `+ Missing in permissions.json: ${p}`),
    ...stalePerms.map((p) => `- Removed from plugin.yml: ${p}`),
  ];
  sections.push({
    name: "permissions.json vs plugin.yml",
    drifts: permDrifts,
    summary: permDrifts.length
      ? `${missingPerms.length} missing, ${stalePerms.length} removed`
      : `${ymlPerms.size} plugin.yml nodes matched`,
  });
  if (permDrifts.length) {
    console.error("\n[DRIFT] permissions.json vs plugin.yml:");
    permDrifts.forEach((line) => console.error(`  ${line}`));
  } else {
    console.log(`[OK] permissions.json (${ymlPerms.size} plugin.yml nodes) matches plugin.yml`);
  }

  // 4. .changelog/*.md <-> docs/changelogs/*.md
  const upstreamChangelogDir = path.join(repo, ".changelog");
  const docsChangelogDir = path.join(DOCS_ROOT, "docs/changelogs");
  if (fs.existsSync(upstreamChangelogDir)) {
    const versionFiles = fs
      .readdirSync(upstreamChangelogDir)
      .filter((f) => /^\d+\.\d+\.\d+\.\d+\.md$/.test(f))
      .sort();
    const missingChangelogs = versionFiles.filter(
      (f) => !fs.existsSync(path.join(docsChangelogDir, f))
    );
    const changelogDrifts = [];
    if (missingChangelogs.length) {
      if (sync) {
        for (const f of missingChangelogs) {
          const ver = f.replace(/\.md$/, "");
          const body = fs.readFileSync(path.join(upstreamChangelogDir, f), "utf8");
          const out = `---\nslug: /changelogs/${ver}\n---\n${body}`;
          fs.writeFileSync(path.join(docsChangelogDir, f), out, "utf8");
          console.log(`[SYNC] Created docs/changelogs/${f}`);
        }
      } else {
        changelogDrifts.push(...missingChangelogs.map((f) => `+ Missing changelog: docs/changelogs/${f}`));
        console.error("\n[DRIFT] docs/changelogs/ vs .changelog/:");
        changelogDrifts.forEach((line) => console.error(`  ${line}`));
      }
    } else {
      console.log(`[OK] docs/changelogs/ (${versionFiles.length} versions) is up to date`);
    }
    sections.push({
      name: "docs/changelogs/ vs .changelog/",
      drifts: changelogDrifts,
      summary: changelogDrifts.length
        ? `${missingChangelogs.length} missing changelog(s)`
        : `${versionFiles.length} versions up to date`,
    });
  }

  const totalDrift = sections.reduce((sum, s) => sum + s.drifts.length, 0);
  writeGitHubSummary(sections, totalDrift);

  if (totalDrift > 0) {
    const summaryParts = sections
      .filter((s) => s.drifts.length > 0)
      .map((s) => `${s.name}: ${s.drifts.length}`);
    if (process.env.GITHUB_ACTIONS === "true") {
      console.log(
        `::warning title=Documentation Drift Detected (Not a Script Error)::Found ${totalDrift} drift item(s) (${summaryParts.join("; ")}). Exit code 1 is intentional to flag out-of-sync docs — see Job Summary for details.`
      );
    }
    console.error("\n======================================================================");
    console.error(`[DRIFT DETECTED] Found ${totalDrift} documentation drift item(s):`);
    summaryParts.forEach((part) => console.error(`  - ${part}`));
    console.error("NOTE: Exit code 1 is intentional to signal documentation drift.");
    console.error("      This is NOT a script crash or CI configuration error.");
    console.error("How to resolve:");
    console.error("  1. Update the listed reference files to match QuickShop-Hikari.");
    console.error("  2. For changelogs, run with --sync (or trigger workflow with sync_changelogs=true).");
    console.error("======================================================================");
    process.exit(1);
  }
  console.log("\nAll documentation checks passed.");
}

main();
