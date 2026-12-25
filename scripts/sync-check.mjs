#!/usr/bin/env node
/**
 * QuickShop-Hikari Documentation Sync & Drift Checker
 *
 * Zero-dependency Node.js (ESM) script that compares upstream QuickShop-Hikari
 * plugin source files against Docusaurus reference files via bidirectional Set Diff:
 *   1. config.yml               <-> src/components/ReferenceBrowser/config.json
 *   2. SimpleCommandManager     <-> src/components/ReferenceBrowser/commands.json
 *   3. plugin.yml permissions   <-> src/components/PermissionsReference/permissions.json
 *   4. .changelog/*.md          <-> docs/changelogs/*.md
 *
 * Usage:
 *   node scripts/sync-check.mjs --repo <path-to-QuickShop-Hikari> [--sync]
 *
 * Options:
 *   --repo <path>   Path to the QuickShop-Hikari repository (default: ../QuickShop-Hikari)
 *   --sync          Automatically create missing docs/changelogs/<ver>.md files with
 *                   Docusaurus frontmatter instead of reporting them as drift
 *
 * Exit Codes:
 *   0  All checks match upstream (or no remaining drift after --sync).
 *   1  Documentation drift detected (intentional signal — NOT a script crash).
 *   2  Runtime / environment error (e.g., upstream --repo path does not exist).
 *
 * Known Parser Assumptions & Limitations:
 *   - Uses lightweight indentation/regex parsers (no third-party YAML or Java AST deps):
 *     * config.yml uses consistent indentation for nested keys and "- " for list items.
 *     * Commands are registered via `.prefix("<name>")` in SimpleCommandManager.java.
 *     * Static permissions live under `permissions:` with 2-space indent in plugin.yml.
 *   - Checks key/node existence (additions & removals) only; default values and prose
 *     descriptions in JSON files still require manual review/updates.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_ROOT = path.resolve(__dirname, "..");

const EXIT_OK = 0;
const EXIT_DRIFT = 1;
const EXIT_ENV_ERROR = 2;

// ---------------------------------------------------------------------------
// CLI Arguments
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// 1. Config Keys: config.yml <-> config.json
// ---------------------------------------------------------------------------

/**
 * Extracts dot-separated leaf keys from Bukkit config.yml using an indentation stack.
 * - Ignores blank lines, comment lines, and YAML list items ("- ...").
 * - Records a path as a leaf key when the line has an inline non-comment value OR
 *   the immediately following line starts a YAML list, preventing parent group headers
 *   from being misclassified as config keys.
 * - Excludes the internal `config-version` metadata key.
 */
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

function checkConfig(repo) {
  const configYmlPath = path.join(repo, "quickshop-bukkit/src/main/resources/config.yml");
  const configJsonPath = path.join(DOCS_ROOT, "src/components/ReferenceBrowser/config.json");

  const ymlKeys = extractConfigYmlKeys(fs.readFileSync(configYmlPath, "utf8"));
  const docCfg = JSON.parse(fs.readFileSync(configJsonPath, "utf8"));
  const docCfgKeys = new Set(docCfg.map((x) => x.key));

  const missing = [...ymlKeys].filter((k) => !docCfgKeys.has(k)).sort();
  const stale = [...docCfgKeys].filter((k) => !ymlKeys.has(k)).sort();
  const drifts = [
    ...missing.map((k) => `+ Missing in config.json: ${k}`),
    ...stale.map((k) => `- Removed from config.yml: ${k}`),
  ];

  return {
    name: "config.json vs config.yml",
    drifts,
    okMessage: `[OK] config.json (${docCfgKeys.size} keys) matches config.yml`,
    summary: drifts.length
      ? `${missing.length} missing, ${stale.length} removed`
      : `${docCfgKeys.size} keys matched`,
  };
}

// ---------------------------------------------------------------------------
// 2. Subcommands: SimpleCommandManager.java <-> commands.json
// ---------------------------------------------------------------------------

/**
 * Extracts player/admin subcommand prefixes registered via `.prefix("<name>")`
 * in SimpleCommandManager.java, filtering out internal `silent*` callback commands.
 */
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

function checkCommands(repo) {
  const scmPath = path.join(
    repo,
    "quickshop-bukkit/src/main/java/com/ghostchu/quickshop/command/SimpleCommandManager.java"
  );
  const commandsJsonPath = path.join(DOCS_ROOT, "src/components/ReferenceBrowser/commands.json");

  const codeCmds = extractCommands(fs.readFileSync(scmPath, "utf8"));
  const docCmds = JSON.parse(fs.readFileSync(commandsJsonPath, "utf8"));
  const docCmdNames = new Set(docCmds.map((x) => x.name));

  const missing = [...codeCmds].filter((c) => !docCmdNames.has(c)).sort();
  const stale = [...docCmdNames].filter((c) => !codeCmds.has(c)).sort();
  const drifts = [
    ...missing.map((c) => `+ Missing in commands.json: ${c}`),
    ...stale.map((c) => `- Not registered in SimpleCommandManager: ${c}`),
  ];

  return {
    name: "commands.json vs SimpleCommandManager.java",
    drifts,
    okMessage: `[OK] commands.json (${docCmdNames.size} commands) matches SimpleCommandManager.java`,
    summary: drifts.length
      ? `${missing.length} missing, ${stale.length} unregistered`
      : `${docCmdNames.size} commands matched`,
  };
}

// ---------------------------------------------------------------------------
// 3. Permissions: plugin.yml <-> permissions.json
// ---------------------------------------------------------------------------

/**
 * Extracts static 2-space indented `quickshop.*` nodes from the `permissions:`
 * section of plugin.yml until the next top-level (0-indent) YAML key.
 */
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

function checkPermissions(repo) {
  const pluginYmlPath = path.join(repo, "quickshop-bukkit/src/main/resources/plugin.yml");
  const permsJsonPath = path.join(DOCS_ROOT, "src/components/PermissionsReference/permissions.json");

  const ymlPerms = extractPluginYmlPerms(fs.readFileSync(pluginYmlPath, "utf8"));
  const docPerms = JSON.parse(fs.readFileSync(permsJsonPath, "utf8"));
  const docPermNodes = new Set(docPerms.map((x) => x.node));

  const missing = [...ymlPerms].filter((p) => !docPermNodes.has(p)).sort();
  // Only flag stale static plugin.yml nodes; skip dynamic placeholder nodes (e.g. `<amount>`).
  const stale = docPerms
    .filter((x) => x.sourceType === "plugin.yml" && !x.node.includes("<") && !ymlPerms.has(x.node))
    .map((x) => x.node)
    .sort();
  const drifts = [
    ...missing.map((p) => `+ Missing in permissions.json: ${p}`),
    ...stale.map((p) => `- Removed from plugin.yml: ${p}`),
  ];

  return {
    name: "permissions.json vs plugin.yml",
    drifts,
    okMessage: `[OK] permissions.json (${ymlPerms.size} plugin.yml nodes) matches plugin.yml`,
    summary: drifts.length
      ? `${missing.length} missing, ${stale.length} removed`
      : `${ymlPerms.size} plugin.yml nodes matched`,
  };
}

// ---------------------------------------------------------------------------
// 4. Changelogs: .changelog/<ver>.md <-> docs/changelogs/<ver>.md
// ---------------------------------------------------------------------------

/**
 * Checks whether every upstream `.changelog/x.y.z.w.md` file exists under
 * `docs/changelogs/`. When `sync` is true, creates missing changelog docs with
 * Docusaurus `slug` frontmatter so CI can open an automated PR.
 */
function checkChangelogs(repo, sync) {
  const upstreamChangelogDir = path.join(repo, ".changelog");
  const docsChangelogDir = path.join(DOCS_ROOT, "docs/changelogs");
  if (!fs.existsSync(upstreamChangelogDir)) {
    return null;
  }

  const versionFiles = fs
    .readdirSync(upstreamChangelogDir)
    .filter((f) => /^\d+\.\d+\.\d+\.\d+\.md$/.test(f))
    .sort();
  const missing = versionFiles.filter(
    (f) => !fs.existsSync(path.join(docsChangelogDir, f))
  );

  const drifts = [];
  if (missing.length) {
    if (sync) {
      for (const f of missing) {
        const ver = f.replace(/\.md$/, "");
        const body = fs.readFileSync(path.join(upstreamChangelogDir, f), "utf8");
        const out = `---\nslug: /changelogs/${ver}\n---\n${body}`;
        fs.writeFileSync(path.join(docsChangelogDir, f), out, "utf8");
        console.log(`[SYNC] Created docs/changelogs/${f}`);
      }
    } else {
      drifts.push(...missing.map((f) => `+ Missing changelog: docs/changelogs/${f}`));
    }
  }

  return {
    name: "docs/changelogs/ vs .changelog/",
    drifts,
    okMessage: `[OK] docs/changelogs/ (${versionFiles.length} versions) is up to date`,
    summary: drifts.length
      ? `${missing.length} missing changelog(s)`
      : `${versionFiles.length} versions up to date`,
  };
}

// ---------------------------------------------------------------------------
// Console & GitHub Actions Reporting
// ---------------------------------------------------------------------------

function printConsoleSection(section) {
  if (section.drifts.length) {
    console.error(`\n[DRIFT] ${section.name}:`);
    section.drifts.forEach((line) => console.error(`  ${line}`));
  } else {
    console.log(section.okMessage);
  }
}

/**
 * Appends a structured Markdown summary table and collapsible diff blocks to
 * GitHub Actions' Job Summary (`$GITHUB_STEP_SUMMARY`) when running in CI.
 */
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

function reportDriftAndExit(sections, totalDrift) {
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
  process.exit(EXIT_DRIFT);
}

// ---------------------------------------------------------------------------
// Entry Point
// ---------------------------------------------------------------------------

function main() {
  const { repo, sync } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(repo)) {
    console.error(`[ERROR] QuickShop-Hikari repo not found at: ${repo}`);
    process.exit(EXIT_ENV_ERROR);
  }

  const sections = [
    checkConfig(repo),
    checkCommands(repo),
    checkPermissions(repo),
    checkChangelogs(repo, sync),
  ].filter(Boolean);

  sections.forEach(printConsoleSection);

  const totalDrift = sections.reduce((sum, s) => sum + s.drifts.length, 0);
  writeGitHubSummary(sections, totalDrift);

  if (totalDrift > 0) {
    reportDriftAndExit(sections, totalDrift);
  }

  console.log("\nAll documentation checks passed.");
  process.exit(EXIT_OK);
}

main();
