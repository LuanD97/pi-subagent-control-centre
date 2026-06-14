import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { SLOT_IDS, type SlotId } from "./state";
import type { AgentDefinition } from "./agents";

export type PresetSource = "project" | "user";

export interface TeamPreset {
  name: string;
  slots: Partial<Record<SlotId, string>>;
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
  slots?: unknown;
  assignments?: unknown;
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

function parseObjectPreset(
  candidateName: string,
  value: unknown,
  source: PresetSource,
  storagePath: string,
): TeamPreset | null {
  if (!value || typeof value !== "object") return null;

  const raw = value as RawPresetObject;
  const name = typeof raw.name === "string" && raw.name.trim().length > 0 ? raw.name.trim() : candidateName;
  if (!name || name.trim().length === 0) return null;

  const slots = normalizeSlots(raw.slots ?? raw.assignments ?? value);
  if (Object.keys(slots).length === 0) return null;

  return {
    name,
    slots,
    source,
    storagePath,
    description: typeof raw.description === "string" ? raw.description.trim() : undefined,
  };
}

function parsePresetDocument(content: string, source: PresetSource, storagePath: string): TeamPreset[] {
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

export function presetPickerLabel(preset: TeamPreset): string {
  return `${preset.name} [${preset.source}]`;
}

export function namesOnlyPreview(preset: TeamPreset): string[] {
  const lines = SLOT_IDS.map((slotId) => {
    const assignment = preset.slots[slotId];
    return `${slotId} -> ${assignment ?? "(clear)"}`;
  });

  return lines;
}

export function expandedPreview(preset: TeamPreset, agents: AgentDefinition[]): string[] {
  const agentMap = new Map(agents.map((agent) => [agent.runtimeName, agent]));

  return SLOT_IDS.map((slotId) => {
    const assignment = preset.slots[slotId];
    if (!assignment) return `${slotId} -> (clear)`;

    const agent = agentMap.get(assignment);
    if (!agent) return `${slotId} -> ${assignment} [missing]`;

    const model = agent.model ? ` model=${agent.model}` : "";
    const scope = ` source=${agent.source}`;
    return `${slotId} -> ${agent.runtimeName}${scope}${model}`;
  });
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
