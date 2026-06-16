import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { stripTypeScriptTypes } from "node:module";

function transpileFile(sourcePath, targetPath, rewrites = []) {
  let source = fs.readFileSync(sourcePath, "utf8");
  for (const { from, to } of rewrites) {
    source = source.replaceAll(from, to);
  }
  const js = stripTypeScriptTypes(source, { mode: "transform" });
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, js, "utf8");
}

export async function loadExtensionModules() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "scc-extension-test-"));
  const moduleDir = path.join(tempDir, "subagent-control-centre");
  const root = process.cwd();
  const sourceDir = path.join(root, ".pi", "extensions", "subagent-control-centre");

  fs.writeFileSync(
    path.join(tempDir, "pi-tui-stub.mjs"),
    [
      "export function truncateToWidth(input, width, ellipsis = '…') {",
      "  const text = String(input ?? '');",
      "  if (width <= 0) return '';",
      "  if (width <= ellipsis.length) return ellipsis.slice(0, width);",
      "  let visible = 0;",
      "  let output = '';",
      "  for (let index = 0; index < text.length; index += 1) {",
      "    const char = text[index];",
      "    if (char === '\\u001b') {",
      "      const match = text.slice(index).match(/^\\u001b\\[[0-9;]*m/);",
      "      if (match) {",
      "        output += match[0];",
      "        index += match[0].length - 1;",
      "        continue;",
      "      }",
      "    }",
      "    if (visible >= width - ellipsis.length) break;",
      "    output += char;",
      "    visible += 1;",
      "  }",
      "  return visible < text.length ? output + ellipsis : text;",
      "}",
      "",
    ].join("\n"),
    "utf8",
  );

  fs.writeFileSync(
    path.join(tempDir, "pi-coding-agent-stub.mjs"),
    [
      "export function parseFrontmatter(content) {",
      "  const text = String(content ?? '');",
      "  const lines = text.replace(/^\\uFEFF/, '').split(/\\r?\\n/);",
      "  if (lines[0]?.trim() !== '---') return { frontmatter: {}, body: text };",
      "  let index = 1;",
      "  const frontmatter = {};",
      "  for (; index < lines.length; index += 1) {",
      "    const line = lines[index];",
      "    if (line.trim() === '---') {",
      "      index += 1;",
      "      break;",
      "    }",
      "    const match = line.match(/^([A-Za-z0-9_-]+):\\s*(.*)$/);",
      "    if (match) frontmatter[match[1]] = match[2].trim();",
      "  }",
      "  return { frontmatter, body: lines.slice(index).join('\\n') };",
      "}",
      "",
    ].join("\n"),
    "utf8",
  );

  const files = [
    "agents.ts",
    "events.ts",
    "launch.ts",
    "logging.ts",
    "policies.ts",
    "presets.ts",
    "state.ts",
    "widget.ts",
  ];

  for (const file of files) {
    transpileFile(
      path.join(sourceDir, file),
      path.join(moduleDir, file.replace(/\.ts$/, ".mjs")),
      [
        { from: 'from "@earendil-works/pi-tui"', to: 'from "../pi-tui-stub.mjs"' },
        { from: 'from "@earendil-works/pi-coding-agent"', to: 'from "../pi-coding-agent-stub.mjs"' },
        { from: 'from "./agents.ts"', to: 'from "./agents.mjs"' },
        { from: 'from "./events.ts"', to: 'from "./events.mjs"' },
        { from: 'from "./launch.ts"', to: 'from "./launch.mjs"' },
        { from: 'from "./logging.ts"', to: 'from "./logging.mjs"' },
        { from: 'from "./policies.ts"', to: 'from "./policies.mjs"' },
        { from: 'from "./presets.ts"', to: 'from "./presets.mjs"' },
        { from: 'from "./state.ts"', to: 'from "./state.mjs"' },
        { from: 'from "./widget.ts"', to: 'from "./widget.mjs"' },
      ],
    );
  }

  const entryPath = path.join(tempDir, "entry.mjs");
  transpileFile(
    path.join(root, ".pi", "extensions", "subagent-control-centre.ts"),
    entryPath,
    [
      { from: 'from "./subagent-control-centre/events.ts"', to: 'from "./subagent-control-centre/events.mjs"' },
      { from: 'from "./subagent-control-centre/launch.ts"', to: 'from "./subagent-control-centre/launch.mjs"' },
      { from: 'from "./subagent-control-centre/logging.ts"', to: 'from "./subagent-control-centre/logging.mjs"' },
      { from: 'from "./subagent-control-centre/policies.ts"', to: 'from "./subagent-control-centre/policies.mjs"' },
      { from: 'from "./subagent-control-centre/state.ts"', to: 'from "./subagent-control-centre/state.mjs"' },
      { from: 'from "./subagent-control-centre/widget.ts"', to: 'from "./subagent-control-centre/widget.mjs"' },
      { from: 'from "./subagent-control-centre/presets.ts"', to: 'from "./subagent-control-centre/presets.mjs"' },
      { from: 'from "./subagent-control-centre/agents.ts"', to: 'from "./subagent-control-centre/agents.mjs"' },
    ],
  );

  const entry = await import(pathToFileURL(entryPath).href);

  return {
    entry,
    cleanup: () => fs.rmSync(tempDir, { recursive: true, force: true }),
  };
}
