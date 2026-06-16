export const DEFAULT_SLOT_COUNT = 6;

export const SLOT_IDS = [
  "slot-1",
  "slot-2",
  "slot-3",
  "slot-4",
  "slot-5",
  "slot-6",
] as const;

export type SlotId = (typeof SLOT_IDS)[number];

export type SlotLifecycleState =
  | "empty"
  | "assigned_idle"
  | "unresolved"
  | "running"
  | "finished"
  | "failed"
  | "interrupting"
  | "interrupt_timeout";

export interface RunSnapshot {
  runId: string;
  assignment: string;
  state: SlotLifecycleState;
  startedAt: number;
  endedAt?: number;
  lastEventLine?: string;
  error?: string;
  toolsStarted: number;
  toolsCompleted: number;
  blockedToolCalls: number;
  promptOverridden?: boolean;
}

export interface SlotRecord {
  slotId: SlotId;
  assignment: string | null;
  state: SlotLifecycleState;
  activeRun: RunSnapshot | null;
  lastRun: RunSnapshot | null;
  updatedAt: number;
}

export interface SlotRegistry {
  slots: Record<SlotId, SlotRecord>;
}

export type SlotRegistryAction =
  | { type: "assign_slot"; slotId: SlotId; assignment: string; timestamp?: number }
  | { type: "clear_slot"; slotId: SlotId; timestamp?: number }
  | { type: "set_unresolved"; slotId: SlotId; assignment?: string; timestamp?: number }
  | {
      type: "run_started";
      slotId: SlotId;
      runId: string;
      assignment?: string;
      timestamp?: number;
      promptOverridden?: boolean;
    }
  | { type: "run_event_line"; slotId: SlotId; runId: string; line: string; timestamp?: number }
  | {
      type: "run_state";
      slotId: SlotId;
      runId: string;
      state: Exclude<SlotLifecycleState, "empty" | "assigned_idle" | "unresolved">;
      timestamp?: number;
      error?: string;
    }
  | {
      type: "run_tools";
      slotId: SlotId;
      runId: string;
      timestamp?: number;
      toolsStarted?: number;
      toolsCompleted?: number;
      blockedToolCalls?: number;
    };

export function createDefaultSlotRegistry(now = Date.now()): SlotRegistry {
  const slots = Object.fromEntries(
    SLOT_IDS.map((slotId) => [slotId, createSlotRecord(slotId, now)]),
  ) as Record<SlotId, SlotRecord>;

  return { slots };
}

function createSlotRecord(slotId: SlotId, now: number): SlotRecord {
  return {
    slotId,
    assignment: null,
    state: "empty",
    activeRun: null,
    lastRun: null,
    updatedAt: now,
  };
}

function nowOr(timestamp?: number): number {
  return timestamp ?? Date.now();
}

function normalizeEventLine(line: string): string | null {
  if (line.includes("[thinking]")) return null;
  return line;
}

export function reduceSlotRegistry(state: SlotRegistry, action: SlotRegistryAction): SlotRegistry {
  const current = state.slots[action.slotId];
  const at = nowOr(action.timestamp);

  let nextSlot: SlotRecord = current;

  switch (action.type) {
    case "assign_slot": {
      const nextState = current.activeRun ? current.state : "assigned_idle";
      if (current.assignment === action.assignment && current.state === nextState) return state;

      nextSlot = {
        ...current,
        assignment: action.assignment,
        state: nextState,
        updatedAt: at,
      };
      break;
    }

    case "clear_slot": {
      if (current.assignment == null && current.state === "empty" && current.activeRun == null) return state;

      nextSlot = {
        ...current,
        assignment: null,
        state: "empty",
        activeRun: null,
        updatedAt: at,
      };
      break;
    }

    case "set_unresolved": {
      const nextAssignment = action.assignment ?? current.assignment;
      if (current.state === "unresolved" && current.assignment === nextAssignment && current.activeRun == null) {
        return state;
      }

      nextSlot = {
        ...current,
        assignment: nextAssignment,
        state: "unresolved",
        activeRun: null,
        updatedAt: at,
      };
      break;
    }

    case "run_started": {
      const assignment = action.assignment ?? current.assignment;
      if (current.activeRun?.runId === action.runId) return state;

      nextSlot = {
        ...current,
        assignment,
        state: assignment ? "running" : "unresolved",
        activeRun: {
          runId: action.runId,
          assignment: assignment ?? "UNASSIGNED",
          state: "running",
          startedAt: at,
          lastEventLine: "+0s [state] running",
          toolsStarted: 0,
          toolsCompleted: 0,
          blockedToolCalls: 0,
          promptOverridden: action.promptOverridden,
        },
        updatedAt: at,
      };
      break;
    }

    case "run_event_line": {
      if (!current.activeRun || current.activeRun.runId !== action.runId) return state;
      const normalized = normalizeEventLine(action.line);
      if (normalized == null) return state;
      if (current.activeRun.lastEventLine === normalized) return state;

      nextSlot = {
        ...current,
        activeRun: {
          ...current.activeRun,
          lastEventLine: normalized,
        },
        updatedAt: at,
      };
      break;
    }

    case "run_tools": {
      if (!current.activeRun || current.activeRun.runId !== action.runId) return state;

      const toolsStarted = action.toolsStarted ?? current.activeRun.toolsStarted;
      const toolsCompleted = action.toolsCompleted ?? current.activeRun.toolsCompleted;
      const blockedToolCalls = action.blockedToolCalls ?? current.activeRun.blockedToolCalls;

      if (
        toolsStarted === current.activeRun.toolsStarted &&
        toolsCompleted === current.activeRun.toolsCompleted &&
        blockedToolCalls === current.activeRun.blockedToolCalls
      ) {
        return state;
      }

      nextSlot = {
        ...current,
        activeRun: {
          ...current.activeRun,
          toolsStarted,
          toolsCompleted,
          blockedToolCalls,
        },
        updatedAt: at,
      };
      break;
    }

    case "run_state": {
      if (!current.activeRun || current.activeRun.runId !== action.runId) return state;

      const runSnapshot: RunSnapshot = {
        ...current.activeRun,
        state: action.state,
        error: action.error,
      };

      if (
        action.state === "running" ||
        action.state === "interrupting" ||
        action.state === "interrupt_timeout"
      ) {
        if (current.state === action.state && current.activeRun.error === action.error) return state;

        nextSlot = {
          ...current,
          state: action.state,
          activeRun: runSnapshot,
          updatedAt: at,
        };
        break;
      }

      nextSlot = {
        ...current,
        state: action.state,
        activeRun: null,
        lastRun: {
          ...runSnapshot,
          endedAt: at,
        },
        updatedAt: at,
      };

      break;
    }
  }

  if (nextSlot === current) return state;

  return {
    ...state,
    slots: {
      ...state.slots,
      [action.slotId]: nextSlot,
    },
  };
}

export function normalizeSlotToken(raw: string): SlotId | null {
  const value = raw.trim().toLowerCase();
  if (SLOT_IDS.includes(value as SlotId)) return value as SlotId;

  const numeric = Number(value);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= SLOT_IDS.length) {
    return `slot-${numeric}` as SlotId;
  }

  return null;
}

export function getSlotGridPosition(slotId: SlotId): { row: number; col: number } {
  const numeric = Number(slotId.split("-")[1]);
  const index = numeric - 1;
  return {
    row: Math.floor(index / 3),
    col: index % 3,
  };
}

export function summarizeStates(registry: SlotRegistry): Record<SlotLifecycleState, number> {
  const counts: Record<SlotLifecycleState, number> = {
    empty: 0,
    assigned_idle: 0,
    unresolved: 0,
    running: 0,
    finished: 0,
    failed: 0,
    interrupting: 0,
    interrupt_timeout: 0,
  };

  for (const slot of Object.values(registry.slots)) {
    counts[slot.state] += 1;
  }

  return counts;
}

export function formatRegistryDiagnostics(registry: SlotRegistry): string[] {
  return SLOT_IDS.map((slotId) => {
    const slot = registry.slots[slotId];
    const runId = slot.activeRun?.runId ?? slot.lastRun?.runId ?? "-";
    const assignment = slot.assignment ?? "<none>";
    const eventLine = slot.activeRun?.lastEventLine ?? slot.lastRun?.lastEventLine ?? "-";
    return `${slot.slotId} state=${slot.state} assignment=${assignment} run=${runId} line=${eventLine}`;
  });
}
