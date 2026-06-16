export type AssignmentScope = "project" | "user" | "both";

export interface ModelPolicyConfig {
  allowlist: string[];
  fallbackModel: string;
}

export interface ModelResolution {
  ok: boolean;
  chosenModel?: string;
  remappedFrom?: string;
  reason?: string;
}

const MUTATING_TOOL_NAMES = new Set(["edit", "write", "bash"]);

export function parseAssignmentScope(input: string | undefined): AssignmentScope | null {
  const value = (input ?? "").trim().toLowerCase();
  if (value === "project" || value === "user" || value === "both") return value;
  return null;
}

export function normalizeModelList(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter(Boolean);
}

export function detectMutatingTools(tools: string[] | undefined): string[] {
  if (!tools || tools.length === 0) return [];

  const seen = new Set<string>();
  const mutating: string[] = [];

  for (const tool of tools) {
    const normalized = tool.trim().toLowerCase();
    if (!normalized || !MUTATING_TOOL_NAMES.has(normalized) || seen.has(normalized)) continue;
    seen.add(normalized);
    mutating.push(normalized);
  }

  return mutating;
}

export function resolveLaunchModel(
  assignmentModel: string | undefined,
  policy: ModelPolicyConfig,
): ModelResolution {
  const allowlist = policy.allowlist.map((value) => value.trim()).filter(Boolean);
  if (allowlist.length === 0) {
    return {
      ok: false,
      reason: "Model allowlist empty. Configure allowlist before launch.",
    };
  }

  const allowed = new Set(allowlist);
  const fallbackModel = policy.fallbackModel.trim();
  if (!fallbackModel) {
    return {
      ok: false,
      reason: "Fallback model missing. Configure fallback before launch.",
    };
  }

  if (!allowed.has(fallbackModel)) {
    return {
      ok: false,
      reason: `Fallback model not in allowlist: ${fallbackModel}`,
    };
  }

  const normalizedAssignmentModel = assignmentModel?.trim();
  if (normalizedAssignmentModel && allowed.has(normalizedAssignmentModel)) {
    return {
      ok: true,
      chosenModel: normalizedAssignmentModel,
    };
  }

  if (normalizedAssignmentModel && normalizedAssignmentModel !== fallbackModel) {
    return {
      ok: true,
      chosenModel: fallbackModel,
      remappedFrom: normalizedAssignmentModel,
    };
  }

  return {
    ok: true,
    chosenModel: fallbackModel,
  };
}
