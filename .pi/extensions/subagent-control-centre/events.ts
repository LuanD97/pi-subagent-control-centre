import { SLOT_IDS, type SlotId, type SlotLifecycleState, type SlotRegistryAction } from "./state.ts";

export type SlotRuntimeEvent =
  | { type: "assignment.set"; slotId: SlotId; assignment: string; timestamp?: number }
  | { type: "assignment.clear"; slotId: SlotId; timestamp?: number }
  | { type: "assignment.unresolved"; slotId: SlotId; assignment?: string; timestamp?: number }
  | {
      type: "run.started";
      slotId: SlotId;
      runId: string;
      assignment?: string;
      promptOverridden?: boolean;
      timestamp?: number;
    }
  | { type: "run.event"; slotId: SlotId; runId: string; line: string; timestamp?: number }
  | {
      type: "run.state";
      slotId: SlotId;
      runId: string;
      state: Exclude<SlotLifecycleState, "empty" | "assigned_idle" | "unresolved">;
      timestamp?: number;
      error?: string;
    }
  | { type: "run.finished"; slotId: SlotId; runId: string; timestamp?: number }
  | { type: "run.failed"; slotId: SlotId; runId: string; timestamp?: number; error?: string }
  | { type: "run.interrupting"; slotId: SlotId; runId: string; timestamp?: number }
  | { type: "run.interrupt_timeout"; slotId: SlotId; runId: string; timestamp?: number }
  | {
      type: "run.tools";
      slotId: SlotId;
      runId: string;
      started?: number;
      completed?: number;
      blocked?: number;
      timestamp?: number;
    };

export function mapRuntimeEventToAction(event: SlotRuntimeEvent): SlotRegistryAction {
  switch (event.type) {
    case "assignment.set":
      return {
        type: "assign_slot",
        slotId: event.slotId,
        assignment: event.assignment,
        timestamp: event.timestamp,
      };

    case "assignment.clear":
      return {
        type: "clear_slot",
        slotId: event.slotId,
        timestamp: event.timestamp,
      };

    case "assignment.unresolved":
      return {
        type: "set_unresolved",
        slotId: event.slotId,
        assignment: event.assignment,
        timestamp: event.timestamp,
      };

    case "run.started":
      return {
        type: "run_started",
        slotId: event.slotId,
        runId: event.runId,
        assignment: event.assignment,
        promptOverridden: event.promptOverridden,
        timestamp: event.timestamp,
      };

    case "run.event":
      return {
        type: "run_event_line",
        slotId: event.slotId,
        runId: event.runId,
        line: event.line,
        timestamp: event.timestamp,
      };

    case "run.state":
      return {
        type: "run_state",
        slotId: event.slotId,
        runId: event.runId,
        state: event.state,
        timestamp: event.timestamp,
        error: event.error,
      };

    case "run.finished":
      return {
        type: "run_state",
        slotId: event.slotId,
        runId: event.runId,
        state: "finished",
        timestamp: event.timestamp,
      };

    case "run.failed":
      return {
        type: "run_state",
        slotId: event.slotId,
        runId: event.runId,
        state: "failed",
        timestamp: event.timestamp,
        error: event.error,
      };

    case "run.interrupting":
      return {
        type: "run_state",
        slotId: event.slotId,
        runId: event.runId,
        state: "interrupting",
        timestamp: event.timestamp,
      };

    case "run.interrupt_timeout":
      return {
        type: "run_state",
        slotId: event.slotId,
        runId: event.runId,
        state: "interrupt_timeout",
        timestamp: event.timestamp,
      };

    case "run.tools":
      return {
        type: "run_tools",
        slotId: event.slotId,
        runId: event.runId,
        toolsStarted: event.started,
        toolsCompleted: event.completed,
        blockedToolCalls: event.blocked,
        timestamp: event.timestamp,
      };
  }
}

const RUN_STATES: Array<Exclude<SlotLifecycleState, "empty" | "assigned_idle" | "unresolved">> = [
  "running",
  "finished",
  "failed",
  "interrupting",
  "interrupt_timeout",
];

export function parseMockRuntimeEvent(rawArgs: string): SlotRuntimeEvent {
  const value = JSON.parse(rawArgs) as Partial<SlotRuntimeEvent>;
  if (!value || typeof value !== "object" || typeof value.type !== "string") {
    throw new Error("Invalid event JSON. Expected object with 'type'.");
  }

  if (typeof value.slotId !== "string" || !SLOT_IDS.includes(value.slotId as SlotId)) {
    throw new Error("Invalid or missing slotId. Expected one of slot-1..slot-6.");
  }

  switch (value.type) {
    case "assignment.set": {
      if (typeof value.assignment !== "string" || value.assignment.length === 0) {
        throw new Error("assignment.set requires non-empty assignment.");
      }
      return value as SlotRuntimeEvent;
    }

    case "assignment.clear":
    case "assignment.unresolved":
      return value as SlotRuntimeEvent;

    case "run.started": {
      if (typeof value.runId !== "string" || value.runId.length === 0) {
        throw new Error("run.started requires non-empty runId.");
      }
      return value as SlotRuntimeEvent;
    }

    case "run.event": {
      if (typeof value.runId !== "string" || typeof value.line !== "string") {
        throw new Error("run.event requires runId and line.");
      }
      return value as SlotRuntimeEvent;
    }

    case "run.state": {
      if (typeof value.runId !== "string" || typeof value.state !== "string") {
        throw new Error("run.state requires runId and state.");
      }
      if (!RUN_STATES.includes(value.state as (typeof RUN_STATES)[number])) {
        throw new Error(`run.state must be one of: ${RUN_STATES.join(", ")}.`);
      }
      return value as SlotRuntimeEvent;
    }

    case "run.finished":
    case "run.failed":
    case "run.interrupting":
    case "run.interrupt_timeout": {
      if (typeof value.runId !== "string" || value.runId.length === 0) {
        throw new Error(`${value.type} requires non-empty runId.`);
      }
      return value as SlotRuntimeEvent;
    }

    case "run.tools": {
      if (typeof value.runId !== "string" || value.runId.length === 0) {
        throw new Error("run.tools requires non-empty runId.");
      }
      const hasCounter =
        typeof value.started === "number" ||
        typeof value.completed === "number" ||
        typeof value.blocked === "number";
      if (!hasCounter) {
        throw new Error("run.tools requires at least one counter: started/completed/blocked.");
      }
      return value as SlotRuntimeEvent;
    }

    default:
      throw new Error(`Unsupported event type: ${value.type}`);
  }
}
