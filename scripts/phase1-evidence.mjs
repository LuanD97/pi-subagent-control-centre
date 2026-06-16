import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const docsDir = path.join(root, "docs");
const outputPath = path.join(docsDir, "phase1-evidence.md");

function readText(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function hasAll(text, needles) {
  return needles.every((needle) => text.includes(needle));
}

function check(id, requirement, pass, evidence) {
  return { id, requirement, pass, evidence };
}

const stateTs = readText(".pi/extensions/subagent-control-centre/state.ts");
const widgetTs = readText(".pi/extensions/subagent-control-centre/widget.ts");
const launchTs = readText(".pi/extensions/subagent-control-centre/launch.ts");
const extensionTs = readText(".pi/extensions/subagent-control-centre.ts");
const contextMd = readText("CONTEXT.md");

const checks = [];

checks.push(
  check(
    "PH1-STATE-ENUM",
    "Canonical Slot states implemented",
    hasAll(stateTs, [
      '"empty"',
      '"assigned_idle"',
      '"unresolved"',
      '"running"',
      '"finished"',
      '"failed"',
      '"interrupting"',
      '"interrupt_timeout"',
    ]),
    "state.ts SlotLifecycleState union",
  ),
);

checks.push(
  check(
    "PH1-GRID-3x2",
    "Grid fixed 3x2 and stable Slot IDs slot-1..slot-6",
    hasAll(widgetTs, ["const GRID_COLS = 3", "const GRID_ROWS = 2"]) &&
      hasAll(stateTs, ['"slot-1"', '"slot-2"', '"slot-3"', '"slot-4"', '"slot-5"', '"slot-6"']),
    "widget.ts GRID_COLS/GRID_ROWS + state.ts SLOT_IDS",
  ),
);

checks.push(
  check(
    "PH1-TILE-TAGS",
    "Tile event line allows assistant/tool/state/system tags and suppresses thinking",
    widgetTs.includes("assistant|tool:[^\\]]+|state|system") &&
      stateTs.includes('line.includes("[thinking]")') &&
      widgetTs.includes('firstLine.includes("[thinking]")'),
    "widget.ts sanitizeEventPreview regex + state.ts normalizeEventLine",
  ),
);

checks.push(
  check(
    "PH1-RUN-START-LINE",
    "Run start emits synthetic +0s [state] running",
    stateTs.includes('lastEventLine: "+0s [state] running"'),
    "state.ts run_started reducer branch",
  ),
);

checks.push(
  check(
    "PH1-BUSY-OVERRIDE-WAIT",
    "Busy Slot flows prompt Override|Wait for launch and assignment changes",
    (launchTs.match(/\["Override", "Wait"\]/g) ?? []).length >= 2 &&
      launchTs.includes("assignment change canceled (Wait)") &&
      launchTs.includes("launch canceled (Wait)"),
    "launch.ts assignment/launch busy handlers",
  ),
);

checks.push(
  check(
    "PH1-INTERRUPT-TIMEOUT",
    "Override timeout leaves interrupt_timeout and blocks replacement auto-start",
    launchTs.includes('state: "interrupt_timeout"') &&
      launchTs.includes("Replacement Run not started"),
    "launch.ts interruptRun + launchSlot timeout path",
  ),
);

checks.push(
  check(
    "PH1-UNRESOLVED-BLOCK",
    "Unresolved Slot launch blocked",
    launchTs.includes("is UNRESOLVED. Select substitute Assignment before launch"),
    "launch.ts launchSlot unresolved guard",
  ),
);

checks.push(
  check(
    "PH1-FORK-PROMPT-OVERRIDE",
    "Fork context + prompt override warning paths implemented",
    hasAll(launchTs, ["--fork", "Prompt override warning", "prompt override confirmed"]),
    "launch.ts startRun fork + override confirm",
  ),
);

checks.push(
  check(
    "PH1-SCOPE-FILTER",
    "Assignment scope controls available with project precedence",
    hasAll(extensionTs, ["scc-assignment-scope", "scc-assignment-scope-set", "project precedence"]) &&
      launchTs.includes("setAssignmentScope") &&
      launchTs.includes('assignmentScope: AssignmentScope = "both"'),
    "subagent-control-centre.ts commands + launch.ts scope state",
  ),
);

checks.push(
  check(
    "PH1-MODEL-POLICY",
    "Model allowlist + fallback required before first Run",
    hasAll(launchTs, [
      "Allowed models for this session",
      "No model allowlist provided. Runs blocked",
      "Fallback model for this session",
      "resolveLaunchModel",
    ]),
    "launch.ts ensureModelPolicy + resolveLaunchModel",
  ),
);

checks.push(
  check(
    "PH1-MUTATE-WARN-ONCE",
    "Mutating tool risk warning+confirm shown once per Slot per session",
    hasAll(launchTs, ["acknowledgedMutatingRiskSlots", "Mutating tool warning", "detectMutatingTools"]),
    "launch.ts confirmMutatingRiskIfNeeded",
  ),
);

checks.push(
  check(
    "PH1-NO-PHASE2-CMDS",
    "No explicit Phase 2 interrupt/resume/retry user commands registered",
    !/registerCommand\("scc-(interrupt|resume|retry)/.test(extensionTs),
    "subagent-control-centre.ts command registry",
  ),
);

const testFiles = fs
  .readdirSync(path.join(root, "tests"), { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".test.mjs"))
  .map((entry) => path.join("tests", entry.name));

const testRun = spawnSync("node", ["--test", ...testFiles], {
  cwd: root,
  encoding: "utf8",
});

checks.push(
  check(
    "PH1-TESTS",
    "Automated tests pass",
    testRun.status === 0,
    `node --test ${testFiles.join(" ")}`,
  ),
);

const passCount = checks.filter((item) => item.pass).length;
const total = checks.length;

const manualItems = [
  "Gate B model/provider allowlist contents require operator input at first launch.",
  "Gate C mutating-tool warning policy remains soft warning+confirm (operator workflow decision).",
  "Pilot duration and GO/NO-GO timing is manual by operator (per session decision).",
  "Live timeline overlap proof for real orchestrated Runs still requires runtime log capture.",
];

const lines = [
  "# Phase 1 Evidence Snapshot",
  "",
  `Generated: ${new Date().toISOString()}`,
  "",
  `Result: **${passCount}/${total} checks passing**`,
  "",
  "## Automated Checks",
  "",
  "| ID | Requirement | Status | Evidence |",
  "|---|---|---|---|",
  ...checks.map((item) => {
    const status = item.pass ? "✅ pass" : "❌ fail";
    return `| ${item.id} | ${item.requirement} | ${status} | \`${item.evidence}\` |`;
  }),
  "",
  "## Test Output (tail)",
  "",
  "```text",
  ...(testRun.stdout || "").trim().split("\n").slice(-40),
  ...(testRun.stderr || "").trim() ? ["", "-- stderr --", ...(testRun.stderr || "").trim().split("\n").slice(-20)] : [],
  "```",
  "",
  "## Manual Follow-ups",
  "",
  ...manualItems.map((item) => `- [ ] ${item}`),
  "",
  "## Related",
  "",
  "- Checklist: `docs/subagent-phase1-deployment-checklist.md`",
  "- Plan: `docs/implementation-plan.md`",
];

fs.mkdirSync(docsDir, { recursive: true });
fs.writeFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");

if (testRun.status !== 0 || passCount !== total) {
  console.error(`phase1-evidence: ${passCount}/${total} checks passing`);
  process.exit(1);
}

console.log(`phase1-evidence: ${passCount}/${total} checks passing`);
console.log(`wrote ${path.relative(root, outputPath)}`);
