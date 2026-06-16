import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { SLOT_IDS, type SlotId } from "./state.ts";
import type { AgentDefinition } from "./agents.ts";

export type PresetSource = "project" | "user";
export type PresetExecutionMode = "chain" | "parallel";

export interface PresetExpectedOutputs {
  summary?: string;
  checklist: string[];
}

export interface PresetStep {
  id: string;
  agent: string;
  requiredInputs: string[];
  expectedOutputs?: PresetExpectedOutputs;
  notes?: string;
  pause?: boolean;
}

export interface PresetWaveStep {
  id: string;
  slotId: SlotId;
  agent: string;
  notes?: string;
}

export interface PresetWave {
  id: string;
  title?: string;
  notes?: string;
  steps: PresetWaveStep[];
}

export interface TeamPreset {
  name: string;
  mode: PresetExecutionMode;
  slots: Partial<Record<SlotId, string>>;
  steps: PresetStep[];
  waves: PresetWave[];
  source: PresetSource;
  storagePath: string;
  description?: string;
}

export interface PresetApplyStep {
  slotId: SlotId;
  action: "assign" | "clear";
  assignment?: string;
}

interface RawPresetObject {
  name?: unknown;
  description?: unknown;
  mode?: unknown;
  slots?: unknown;
  assignments?: unknown;
  steps?: unknown;
  waves?: unknown;
}

function nearestProjectPresetFile(cwd: string): string | null {
  let current = cwd;
  while (true) {
    const candidate = path.join(current, ".pi", "presets", "subagent-teams.json");
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

function nearestProjectRoot(cwd: string): string {
  let current = cwd;
  while (true) {
    const gitDir = path.join(current, ".git");
    if (fs.existsSync(gitDir)) return current;
    const parent = path.dirname(current);
    if (parent === current) return cwd;
    current = parent;
  }
}

function userPresetFilePath(): string {
  return path.join(os.homedir(), ".pi", "agent", "presets", "subagent-teams.json");
}

export function expectedPresetPaths(cwd: string): { project: string; user: string } {
  const projectRoot = nearestProjectRoot(cwd);
  return {
    project: path.join(projectRoot, ".pi", "presets", "subagent-teams.json"),
    user: userPresetFilePath(),
  };
}

function normalizeStringArray(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim())
      .filter(Boolean);
  }

  if (typeof input === "string") {
    return input
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter(Boolean);
  }

  return [];
}

function normalizeSlots(input: unknown): Partial<Record<SlotId, string>> {
  if (!input || typeof input !== "object") return {};

  const output: Partial<Record<SlotId, string>> = {};
  for (const slotId of SLOT_IDS) {
    const value = (input as Record<string, unknown>)[slotId];
    if (typeof value === "string" && value.trim().length > 0) {
      output[slotId] = value.trim();
    }
  }
  return output;
}

function stringValue(input: unknown): string | undefined {
  return typeof input === "string" && input.trim().length > 0 ? input.trim() : undefined;
}

function parseExecutionMode(raw: RawPresetObject, fallback: PresetExecutionMode): PresetExecutionMode {
  const value = stringValue(raw.mode);
  if (value === "chain" || value === "parallel") return value;

  if (Array.isArray(raw.steps) && raw.steps.length > 0) return "chain";
  if (Array.isArray(raw.waves) && raw.waves.length > 0) return "parallel";

  return fallback;
}

function parseExpectedOutputs(input: unknown): PresetExpectedOutputs | undefined {
  if (typeof input === "string") {
    const summary = input.trim();
    return summary ? { summary, checklist: [] } : undefined;
  }

  if (Array.isArray(input)) {
    const checklist = normalizeStringArray(input);
    return checklist.length > 0 ? { checklist } : undefined;
  }

  if (!input || typeof input !== "object") return undefined;

  const record = input as Record<string, unknown>;
  const summary = stringValue(record.summary);
  const checklist = normalizeStringArray(record.checklist ?? record.items ?? record.expected);

  if (!summary && checklist.length === 0) return undefined;
  return { summary, checklist };
}

function parsePresetSteps(input: unknown): PresetStep[] {
  if (!Array.isArray(input)) return [];

  return input
    .map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const raw = item as Record<string, unknown>;
      const agent = stringValue(raw.agent);
      if (!agent) return null;

      return {
        id: stringValue(raw.id) ?? `step-${index + 1}`,
        agent,
        requiredInputs: normalizeStringArray(raw.requiredInputs ?? raw.inputs),
        expectedOutputs: parseExpectedOutputs(raw.expectedOutputs),
        notes: stringValue(raw.notes),
        pause: raw.pause === true,
      } satisfies PresetStep;
    })
    .filter((item): item is PresetStep => item != null);
}

function parseWaveSteps(input: unknown, waveIndex: number): PresetWaveStep[] {
  if (!Array.isArray(input)) return [];

  return input
    .map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const raw = item as Record<string, unknown>;
      const agent = stringValue(raw.agent);
      const slotId = stringValue(raw.slotId);
      if (!agent || !slotId || !SLOT_IDS.includes(slotId as SlotId)) return null;

      return {
        id: stringValue(raw.id) ?? `wave-${waveIndex + 1}-step-${index + 1}`,
        slotId: slotId as SlotId,
        agent,
        notes: stringValue(raw.notes),
      } satisfies PresetWaveStep;
    })
    .filter((item): item is PresetWaveStep => item != null);
}

function parsePresetWaves(input: unknown): PresetWave[] {
  if (!Array.isArray(input)) return [];

  return input
    .map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const raw = item as Record<string, unknown>;
      const steps = parseWaveSteps(raw.steps, index);
      if (steps.length === 0) return null;

      return {
        id: stringValue(raw.id) ?? `wave-${index + 1}`,
        title: stringValue(raw.title),
        notes: stringValue(raw.notes),
        steps,
      } satisfies PresetWave;
    })
    .filter((item): item is PresetWave => item != null);
}

function parseObjectPreset(
  candidateName: string,
  value: unknown,
  source: PresetSource,
  storagePath: string,
): TeamPreset | null {
  if (!value || typeof value !== "object") return null;

  const raw = value as RawPresetObject;
  const name = stringValue(raw.name) ?? candidateName;
  if (!name) return null;

  const slots = normalizeSlots(raw.slots ?? raw.assignments ?? value);
  const steps = parsePresetSteps(raw.steps);
  const waves = parsePresetWaves(raw.waves);
  if (Object.keys(slots).length === 0 && steps.length === 0 && waves.length === 0) return null;

  const mode = parseExecutionMode(raw, waves.length > 0 && steps.length === 0 ? "parallel" : "chain");

  return {
    name,
    mode,
    slots,
    steps,
    waves,
    source,
    storagePath,
    description: stringValue(raw.description),
  };
}

export function parsePresetDocument(content: string, source: PresetSource, storagePath: string): TeamPreset[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return [];
  }

  if (Array.isArray(parsed)) {
    return parsed
      .map((item, index) => parseObjectPreset(`preset-${index + 1}`, item, source, storagePath))
      .filter((item): item is TeamPreset => item != null);
  }

  if (!parsed || typeof parsed !== "object") return [];

  const root = parsed as Record<string, unknown>;

  if (Array.isArray(root.presets)) {
    return root.presets
      .map((item, index) => parseObjectPreset(`preset-${index + 1}`, item, source, storagePath))
      .filter((item): item is TeamPreset => item != null);
  }

  const presets: TeamPreset[] = [];
  for (const [name, value] of Object.entries(root)) {
    const preset = parseObjectPreset(name, value, source, storagePath);
    if (preset) presets.push(preset);
  }

  return presets;
}

function loadPresetFile(filePath: string, source: PresetSource): TeamPreset[] {
  if (!fs.existsSync(filePath)) return [];

  let content: string;
  try {
    content = fs.readFileSync(filePath, "utf8");
  } catch {
    return [];
  }

  return parsePresetDocument(content, source, filePath);
}

export function discoverTeamPresets(cwd: string): TeamPreset[] {
  const projectFile = nearestProjectPresetFile(cwd);
  const userFile = userPresetFilePath();

  const projectPresets = projectFile ? loadPresetFile(projectFile, "project") : [];
  const userPresets = loadPresetFile(userFile, "user");

  return [...projectPresets, ...userPresets];
}

export function presetModeLabel(mode: PresetExecutionMode): string {
  return mode;
}

export function presetPickerLabel(preset: TeamPreset): string {
  return `${preset.name} [${preset.mode}, ${preset.source}]`;
}

export function presetPlanSummary(preset: TeamPreset): string {
  if (preset.mode === "chain") {
    return `${preset.steps.length} step${preset.steps.length === 1 ? "" : "s"}`;
  }

  const activeSlots = Object.values(preset.slots).filter((value) => typeof value === "string").length;
  const waveCount = preset.waves.length;
  return `${waveCount} wave${waveCount === 1 ? "" : "s"}, ${activeSlots} active slot${activeSlots === 1 ? "" : "s"}`;
}

function formatStepLine(step: PresetStep, agents: AgentDefinition[], expanded = false): string {
  const agentMap = new Map(agents.map((agent) => [agent.runtimeName, agent]));
  const agent = agentMap.get(step.agent);
  const inputs = step.requiredInputs.length > 0 ? ` inputs:${step.requiredInputs.join("|")}` : "";
  const outputs = step.expectedOutputs
    ? ` outputs:${step.expectedOutputs.summary ?? ""}${step.expectedOutputs.checklist.length > 0 ? ` checklist:${step.expectedOutputs.checklist.join("|")}` : ""}`
    : "";
  const pause = step.pause ? " [pause]" : "";
  const agentDetails = expanded && agent ? ` source=${agent.source}${agent.model ? ` model=${agent.model}` : ""}` : "";
  return `${step.id} -> ${step.agent}${pause}${inputs}${outputs}${agentDetails}`.trim();
}

function formatWaveLine(wave: PresetWave, agents: AgentDefinition[], expanded = false): string[] {
  const header = wave.title ? `${wave.id} (${wave.title})` : wave.id;
  const lines = [`${header}${wave.notes ? ` — ${wave.notes}` : ""}`];
  for (const step of wave.steps) {
    const agent = agents.find((candidate) => candidate.runtimeName === step.agent);
    const model = expanded && agent?.model ? ` model=${agent.model}` : "";
    const source = expanded && agent ? ` source=${agent.source}` : "";
    const notes = step.notes ? ` notes:${step.notes}` : "";
    lines.push(`  ${step.id} @ ${step.slotId} -> ${step.agent}${source}${model}${notes}`.trim());
  }
  return lines;
}

export function namesOnlyPreview(preset: TeamPreset): string[] {
  const lines: string[] = [`mode: ${preset.mode}`, `summary: ${presetPlanSummary(preset)}`];

  if (preset.description) lines.push(`description: ${preset.description}`);

  if (preset.steps.length > 0) {
    lines.push("steps:");
    for (const step of preset.steps) {
      const pause = step.pause ? " [pause]" : "";
      lines.push(`  ${step.id} -> ${step.agent}${pause}`);
    }
  }

  if (preset.waves.length > 0) {
    lines.push("waves:");
    for (const wave of preset.waves) {
      lines.push(`  ${wave.id}${wave.title ? ` (${wave.title})` : ""}: ${wave.steps.length} step(s)`);
    }
  }

  lines.push("slots:");
  for (const slotId of SLOT_IDS) {
    const assignment = preset.slots[slotId];
    lines.push(`  ${slotId} -> ${assignment ?? "(clear)"}`);
  }

  return lines;
}

export function expandedPreview(preset: TeamPreset, agents: AgentDefinition[]): string[] {
  const lines: string[] = [`mode: ${preset.mode}`, `summary: ${presetPlanSummary(preset)}`];

  if (preset.description) lines.push(`description: ${preset.description}`);

  if (preset.steps.length > 0) {
    lines.push("steps:");
    for (const step of preset.steps) {
      lines.push(`  ${formatStepLine(step, agents, true)}`);
    }
  }

  if (preset.waves.length > 0) {
    lines.push("waves:");
    for (const wave of preset.waves) {
      for (const line of formatWaveLine(wave, agents, true)) {
        lines.push(`  ${line}`);
      }
    }
  }

  lines.push("slots:");
  const agentMap = new Map(agents.map((agent) => [agent.runtimeName, agent]));
  for (const slotId of SLOT_IDS) {
    const assignment = preset.slots[slotId];
    if (!assignment) {
      lines.push(`  ${slotId} -> (clear)`);
      continue;
    }

    const agent = agentMap.get(assignment);
    if (!agent) {
      lines.push(`  ${slotId} -> ${assignment} [missing]`);
      continue;
    }

    const model = agent.model ? ` model=${agent.model}` : "";
    const scope = ` source=${agent.source}`;
    lines.push(`  ${slotId} -> ${agent.runtimeName}${scope}${model}`);
  }

  return lines;
}

export function buildPresetApplyPlan(preset: TeamPreset): PresetApplyStep[] {
  return SLOT_IDS.map((slotId) => {
    const assignment = preset.slots[slotId];
    if (typeof assignment === "string" && assignment.trim().length > 0) {
      return {
        slotId,
        action: "assign" as const,
        assignment: assignment.trim(),
      };
    }

    return {
      slotId,
      action: "clear" as const,
    };
  });
}
