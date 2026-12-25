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

function main() {
  const { repo, sync } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(repo)) {
    console.error(`[ERROR] QuickShop-Hikari repo not found at: ${repo}`);
    process.exit(2);
  }

  let hasDrift = false;

  // 1. config.yml <-> config.json
  const configYmlPath = path.join(repo, "quickshop-bukkit/src/main/resources/config.yml");
  const configJsonPath = path.join(DOCS_ROOT, "src/components/ReferenceBrowser/config.json");
  const ymlKeys = extractConfigYmlKeys(fs.readFileSync(configYmlPath, "utf8"));
  const docCfg = JSON.parse(fs.readFileSync(configJsonPath, "utf8"));
  const docCfgKeys = new Set(docCfg.map((x) => x.key));

  const missingCfg = [...ymlKeys].filter((k) => !docCfgKeys.has(k)).sort();
  const staleCfg = [...docCfgKeys].filter((k) => !ymlKeys.has(k)).sort();
  if (missingCfg.length || staleCfg.length) {
    hasDrift = true;
    console.error("\n[DRIFT] config.json vs config.yml:");
    missingCfg.forEach((k) => console.error(`  + Missing in config.json: ${k}`));
    staleCfg.forEach((k) => console.error(`  - Removed from config.yml: ${k}`));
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
  if (missingCmds.length || staleCmds.length) {
    hasDrift = true;
    console.error("\n[DRIFT] commands.json vs SimpleCommandManager.java:");
    missingCmds.forEach((c) => console.error(`  + Missing in commands.json: ${c}`));
    staleCmds.forEach((c) => console.error(`  - Not registered in SimpleCommandManager: ${c}`));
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
  if (missingPerms.length || stalePerms.length) {
    hasDrift = true;
    console.error("\n[DRIFT] permissions.json vs plugin.yml:");
    missingPerms.forEach((p) => console.error(`  + Missing in permissions.json: ${p}`));
    stalePerms.forEach((p) => console.error(`  - Removed from plugin.yml: ${p}`));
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
        hasDrift = true;
        console.error("\n[DRIFT] docs/changelogs/ vs .changelog/:");
        missingChangelogs.forEach((f) => console.error(`  + Missing changelog: docs/changelogs/${f}`));
      }
    } else {
      console.log(`[OK] docs/changelogs/ (${versionFiles.length} versions) is up to date`);
    }
  }

  if (hasDrift) {
    console.error("\nDocumentation drift detected! Please update the reference files or run with --sync.");
    process.exit(1);
  }
  console.log("\nAll documentation checks passed.");
}

main();
