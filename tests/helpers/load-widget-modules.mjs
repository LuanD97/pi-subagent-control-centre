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
  fs.writeFileSync(targetPath, js, "utf8");
}

export async function loadWidgetModules() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "scc-widget-test-"));
  const statePath = path.join(tempDir, "state.mjs");
  const widgetPath = path.join(tempDir, "widget.mjs");
  const piTuiStubPath = path.join(tempDir, "pi-tui-stub.mjs");

  const root = process.cwd();
  const stateSource = path.join(root, ".pi", "extensions", "subagent-control-centre", "state.ts");
  const widgetSource = path.join(root, ".pi", "extensions", "subagent-control-centre", "widget.ts");

  fs.writeFileSync(
    piTuiStubPath,
    [
      "const ANSI_RE = /\\u001b\\[[0-9;]*m/g;",
      "",
      "export function truncateToWidth(input, width, ellipsis = '…') {",
      "  const text = String(input ?? '');",
      "  if (width <= 0) return '';",
      "  if (width <= ellipsis.length) return ellipsis.slice(0, width);",
      "",
      "  let visible = 0;",
      "  let output = '';",
      "  let index = 0;",
      "",
      "  while (index < text.length && visible < width - ellipsis.length) {",
      "    const char = text[index];",
      "    if (char === '\\u001b') {",
      "      const match = text.slice(index).match(/^\\u001b\\[[0-9;]*m/);",
      "      if (match) {",
      "        output += match[0];",
      "        index += match[0].length;",
      "        continue;",
      "      }",
      "    }",
      "",
      "    output += char;",
      "    visible += 1;",
      "    index += 1;",
      "  }",
      "",
      "  return visible < text.length ? output + ellipsis : text;",
      "}",
      "",
    ].join("\n"),
    "utf8",
  );

  transpileFile(stateSource, statePath);
  transpileFile(widgetSource, widgetPath, [
    { from: 'from "@earendil-works/pi-tui"', to: 'from "./pi-tui-stub.mjs"' },
    { from: 'from "./state.ts"', to: 'from "./state.mjs"' },
  ]);

  const state = await import(pathToFileURL(statePath).href);
  const widget = await import(pathToFileURL(widgetPath).href);

  return {
    state,
    widget,
    cleanup: () => fs.rmSync(tempDir, { recursive: true, force: true }),
  };
}
