import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { mapRuntimeEventToAction, parseMockRuntimeEvent } from "./subagent-control-centre/events";
import { LaunchController } from "./subagent-control-centre/launch";
import {
  createDefaultSlotRegistry,
  DEFAULT_SLOT_COUNT,
  reduceSlotRegistry,
  summarizeStates,
  type SlotRegistry,
  type SlotRegistryAction,
} from "./subagent-control-centre/state";
import { SubagentGridWidget } from "./subagent-control-centre/widget";

const STATUS_KEY = "subagent-control-centre";
const WIDGET_KEY = "subagent-grid";

function renderDiagnostics(ctx: ExtensionContext, registry: SlotRegistry): void {
  const counts = summarizeStates(registry);
  const status = [
    `slots:${DEFAULT_SLOT_COUNT}`,
    `running:${counts.running}`,
    `failed:${counts.failed}`,
    `timeouts:${counts.interrupt_timeout}`,
    `unresolved:${counts.unresolved}`,
  ].join(" ");

  ctx.ui.setStatus(STATUS_KEY, status);
  ctx.ui.setWidget(WIDGET_KEY, (_tui, theme) => new SubagentGridWidget(registry, theme), {
    placement: "belowEditor",
  });
}

export default function subagentControlCentre(pi: ExtensionAPI): void {
  let registry = createDefaultSlotRegistry();

  const applyAction = (ctx: ExtensionContext, action: SlotRegistryAction): void => {
    registry = reduceSlotRegistry(registry, action);
    renderDiagnostics(ctx, registry);
  };

  const launchController = new LaunchController(
    () => registry,
    (ctx, action) => applyAction(ctx, action),
  );

  pi.on("session_start", async (_event, ctx) => {
    renderDiagnostics(ctx, registry);
    ctx.ui.notify("Subagent Control Centre M1+M2+M3 loaded (state + grid + launch).", "info");
  });

  pi.on("session_shutdown", async () => {
    launchController.dispose();
  });

  pi.registerCommand("scc-state", {
    description: "Show Subagent Control Centre state diagnostics",
    handler: async (_args, ctx) => {
      renderDiagnostics(ctx, registry);
      ctx.ui.notify("SCC diagnostics refreshed.", "info");
    },
  });

  pi.registerCommand("scc-slot", {
    description: "Show Slot details: /scc-slot <slot-id>",
    handler: async (args, ctx) => {
      const slotId = (args ?? "").trim() as keyof typeof registry.slots;
      const slot = registry.slots[slotId];
      if (!slot) {
        ctx.ui.notify("Usage: /scc-slot <slot-1..slot-6>", "warning");
        return;
      }

      const run = slot.activeRun ?? slot.lastRun;
      const details = [
        `${slot.slotId}`,
        `state=${slot.state}`,
        `assignment=${slot.assignment ?? "<none>"}`,
        `run=${run?.runId ?? "-"}`,
        `error=${run?.error ?? "-"}`,
        `event=${run?.lastEventLine ?? "-"}`,
      ].join(" | ");
      ctx.ui.notify(details, "info");
    },
  });

  pi.registerCommand("scc-reset", {
    description: "Reset Slot registry to default 6 empty Slots",
    handler: async (_args, ctx) => {
      launchController.dispose();
      registry = createDefaultSlotRegistry();
      renderDiagnostics(ctx, registry);
      ctx.ui.notify("SCC registry reset.", "info");
    },
  });

  pi.registerCommand("scc-assign", {
    description: "Assign agent to Slot: /scc-assign <slot-id> <assignment>",
    handler: async (args, ctx) => {
      launchController.assignSlot(ctx, args ?? "");
    },
  });

  pi.registerCommand("scc-launch", {
    description: "Launch Assignment on Slot: /scc-launch <slot-id> [launch prompt]",
    handler: async (args, ctx) => {
      await launchController.launchSlot(ctx, args ?? "");
    },
  });

  pi.registerCommand("scc-event", {
    description: "Apply mock Slot runtime event JSON to state engine",
    handler: async (args, ctx) => {
      const raw = args?.trim();
      if (!raw) {
        ctx.ui.notify(
          "Usage: /scc-event {\"type\":\"run.started\",\"slotId\":\"slot-1\",\"runId\":\"r-1\"}",
          "warning",
        );
        return;
      }

      try {
        const event = parseMockRuntimeEvent(raw);
        const action = mapRuntimeEventToAction(event);
        applyAction(ctx, action);
        ctx.ui.notify(`Applied ${event.type} on ${event.slotId}.`, "info");
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        ctx.ui.notify(`scc-event failed: ${message}`, "error");
      }
    },
  });
}
