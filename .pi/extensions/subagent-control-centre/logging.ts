import * as fs from "node:fs";
import * as path from "node:path";
import type { SlotRegistryAction } from "./state.ts";

interface ActionLogRecord {
  ts: string;
  type: "slot_action";
  action: SlotRegistryAction["type"];
  slotId: string;
  runId?: string;
  state?: string;
  assignment?: string;
  error?: string;
  line?: string;
  toolsStarted?: number;
  toolsCompleted?: number;
  blockedToolCalls?: number;
}

interface SystemLogRecord {
  ts: string;
  type: "system";
  event: string;
  details?: Record<string, unknown>;
}

export class SlotEventLogger {
  readonly filePath: string;

  constructor(cwd: string) {
    this.filePath = path.join(cwd, ".pi", "logs", "subagent-control-centre.events.jsonl");
  }

  logAction(action: SlotRegistryAction): void {
    const record: ActionLogRecord = {
      ts: new Date(action.timestamp ?? Date.now()).toISOString(),
      type: "slot_action",
      action: action.type,
      slotId: action.slotId,
    };

    switch (action.type) {
      case "assign_slot":
        record.assignment = action.assignment;
        break;
      case "set_unresolved":
        record.assignment = action.assignment;
        record.state = "unresolved";
        break;
      case "run_started":
        record.runId = action.runId;
        record.assignment = action.assignment;
        record.state = "running";
        break;
      case "run_event_line":
        record.runId = action.runId;
        record.line = action.line;
        break;
      case "run_state":
        record.runId = action.runId;
        record.state = action.state;
        record.error = action.error;
        break;
      case "run_tools":
        record.runId = action.runId;
        record.toolsStarted = action.toolsStarted;
        record.toolsCompleted = action.toolsCompleted;
        record.blockedToolCalls = action.blockedToolCalls;
        break;
      case "clear_slot":
        record.state = "empty";
        break;
    }

    this.append(record);
  }

  logSystem(event: string, details?: Record<string, unknown>): void {
    const record: SystemLogRecord = {
      ts: new Date().toISOString(),
      type: "system",
      event,
      details,
    };

    this.append(record);
  }

  private append(record: ActionLogRecord | SystemLogRecord): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.appendFileSync(this.filePath, `${JSON.stringify(record)}\n`, "utf8");
    } catch {
      // logging must not break extension flow
    }
  }
}
