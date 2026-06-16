import type { Component } from "@earendil-works/pi-tui";
import { SLOT_IDS, type SlotLifecycleState, type SlotRecord, type SlotRegistry } from "./state.ts";

function truncateToWidth(input: string, width: number, ellipsis = "…"): string {
  const text = String(input ?? "");
  if (width <= 0) return "";
  if (text.length <= width) return text;
  if (width <= ellipsis.length) return ellipsis.slice(0, width);
  return text.slice(0, width - ellipsis.length) + ellipsis;
}

const GRID_COLS = 3;
const GRID_ROWS = 2;
const TILE_GAP = " ";
const MIN_TILE_WIDTH = 18;

type ThemeLike = {
  fg: (token: string, text: string) => string;
  bold: (text: string) => string;
};

export interface BannerAnimationState {
  active: boolean;
  frame: number;
  progress: number;
  presetName?: string;
  presetMode?: "chain" | "parallel";
}

function statusBadge(state: SlotLifecycleState): string {
  switch (state) {
    case "running":
      return "● RUNNING";
    case "interrupting":
      return "… INTERRUPTING";
    case "interrupt_timeout":
      return "! TIMEOUT";
    case "failed":
      return "✖ FAILED";
    case "finished":
      return "✓ FINISHED";
    case "unresolved":
      return "! UNRESOLVED";
    case "assigned_idle":
      return "○ IDLE";
    case "empty":
      return "○ EMPTY";
  }
}

function borderColorToken(state: SlotLifecycleState): string {
  switch (state) {
    case "running":
      return "error";
    case "empty":
    case "assigned_idle":
      return "dim";
    case "finished":
      return "muted";
    case "failed":
    case "interrupting":
    case "interrupt_timeout":
    case "unresolved":
      return "warning";
  }
}

function sanitizeEventPreview(line: string | undefined): string {
  if (!line || line.trim().length === 0) return "+0s [system] waiting";

  const firstLine = line.split("\n", 1)[0] ?? line;
  if (firstLine.includes("[thinking]")) return "+0s [system] thinking suppressed";

  const hasRelativeTs = /^\+\d+(s|m|h)\s/.test(firstLine);
  const tagMatch = firstLine.match(/\[(assistant|tool:[^\]]+|state|system)\]/);

  if (hasRelativeTs && tagMatch) return firstLine;

  const stripped = firstLine.replace(/\[[^\]]+\]/g, "").trim();
  return `+0s [system] ${stripped || "event"}`;
}

function slotEventLine(slot: SlotRecord): string {
  return sanitizeEventPreview(slot.activeRun?.lastEventLine ?? slot.lastRun?.lastEventLine);
}

function slotAssignment(slot: SlotRecord): string {
  if (!slot.assignment) return "Placeholder";
  return slot.assignment;
}

function slotToolsSummary(slot: SlotRecord): string {
  const run = slot.activeRun ?? slot.lastRun;
  const started = run?.toolsStarted ?? 0;
  const completed = run?.toolsCompleted ?? 0;
  const blocked = run?.blockedToolCalls ?? 0;
  return blocked > 0 ? `tools: ${completed}/${started} blocked:${blocked}` : `tools: ${completed}/${started}`;
}

function makeTile(slot: SlotRecord, tileWidth: number, theme: ThemeLike): string[] {
  const inner = tileWidth - 2;
  const borderToken = borderColorToken(slot.state);
  const border = (text: string): string => theme.fg(borderToken, text);

  const top = border(`┌${"─".repeat(inner)}┐`);
  const bottom = border(`└${"─".repeat(inner)}┘`);

  const overrideBadge = slot.activeRun?.promptOverridden ? " | ⚠ PROMPT OVERRIDE" : "";
  const header = `${slotAssignment(slot)} | ${statusBadge(slot.state)}${overrideBadge}`;
  const tools = slotToolsSummary(slot);
  const eventLine = slotEventLine(slot);

  const middle = [
    `${border("│")}${truncateToWidth(theme.bold(header), inner, "…", true)}${border("│")}`,
    `${border("│")}${truncateToWidth(tools, inner, "…", true)}${border("│")}`,
    `${border("│")}${truncateToWidth(eventLine, inner, "…", true)}${border("│")}`,
  ];

  return [top, ...middle, bottom];
}

function renderNarrowList(registry: SlotRegistry, width: number, theme: ThemeLike): string[] {
  const lines = [truncateToWidth(theme.fg("warning", "subagent-grid: narrow viewport fallback"), width, "…")];
  for (const slotId of SLOT_IDS) {
    const slot = registry.slots[slotId];
    const text = `${slot.slotId} ${statusBadge(slot.state)} ${slotAssignment(slot)} ${slotToolsSummary(slot)} ${slotEventLine(slot)}`;
    lines.push(truncateToWidth(text, width, "…"));
  }
  return lines;
}

function textWidth(input: string): number {
  let width = 0;
  for (const char of input) {
    if (/\p{Mark}/u.test(char)) continue;
    if (/\p{Extended_Pictographic}/u.test(char)) {
      width += 2;
      continue;
    }

    width += 1;
  }

  return width;
}

function centerLine(line: string, width: number): string {
  const clipped = truncateToWidth(line, width, "…");
  const clippedWidth = textWidth(clipped);
  if (clippedWidth >= width) return clipped;

  const left = Math.floor((width - clippedWidth) / 2);
  return `${" ".repeat(left)}${clipped}`;
}

function renderBanner(width: number, theme: ThemeLike, intro?: BannerAnimationState): string[] {
  const title = "🤖 SUBAGENT CONTROL CENTRE";
  const activeLabel = intro?.presetName && intro?.presetMode ? `preset:${intro.presetName} | mode:${intro.presetMode}` : null;

  if (intro?.active) {
    const spinnerFrames = ["|", "/", "-", "\\"];
    const cursorFrames = ["▏", "▎", "▍", "▌", "▋", "▊", "▉", "█"];
    const spinner = spinnerFrames[intro.frame % spinnerFrames.length];
    const cursor = cursorFrames[intro.frame % cursorFrames.length];
    const clampedProgress = Math.max(0, Math.min(1, intro.progress));

    const revealCount = Math.max(1, Math.floor(title.length * clampedProgress));
    const revealed = title.slice(0, revealCount);

    if (width < 28) {
      const compact = centerLine(`${revealed}${cursor}`, width);
      return [theme.bold(compact)];
    }

    const barWidth = 18;
    const fill = Math.floor(barWidth * clampedProgress);
    const bar = `${"#".repeat(fill)}${".".repeat(barWidth - fill)}`;

    const top = centerLine(`/::[ boot ${spinner} ]::\\`, width);
    const mid = centerLine(`|> ${revealed}${cursor} <|`, width);
    const bot = centerLine(`\\::[ init ${bar} ]::/`, width);

    return [theme.fg("muted", top), theme.bold(mid), theme.fg("muted", bot)];
  }

  if (width < 28) {
    const base = centerLine(truncateToWidth(title, width, "…"), width);
    return [theme.bold(base)];
  }

  const top = centerLine(activeLabel ?? "/::[ $ fork | run | monitor | launch ]::\\", width);
  const mid = centerLine(`|> ${title} <|`, width);
  const bot = centerLine(activeLabel ? "\\::[ active preset loaded ]::/" : "\\::[ status: live | mode: phase-1 ]::/", width);

  return [theme.fg("muted", top), theme.bold(mid), theme.fg("muted", bot)];
}

export class SubagentGridWidget implements Component {
  private readonly registry: SlotRegistry;
  private readonly theme: ThemeLike;
  private readonly bannerAnimation?: BannerAnimationState;

  constructor(registry: SlotRegistry, theme: ThemeLike, bannerAnimation?: BannerAnimationState) {
    this.registry = registry;
    this.theme = theme;
    this.bannerAnimation = bannerAnimation;
  }

  invalidate(): void {
    // stateless render
  }

  render(width: number): string[] {
    const bannerLines = renderBanner(width, this.theme, this.bannerAnimation);
    const tileWidth = Math.floor((width - (GRID_COLS - 1) * TILE_GAP.length) / GRID_COLS);
    if (tileWidth < MIN_TILE_WIDTH) {
      return [...bannerLines, "", ...renderNarrowList(this.registry, width, this.theme)];
    }

    const lines: string[] = [...bannerLines, ""];

    for (let row = 0; row < GRID_ROWS; row += 1) {
      const rowSlotIds = SLOT_IDS.slice(row * GRID_COLS, row * GRID_COLS + GRID_COLS);
      const tiles = rowSlotIds.map((slotId) => makeTile(this.registry.slots[slotId], tileWidth, this.theme));

      for (let lineIndex = 0; lineIndex < tiles[0].length; lineIndex += 1) {
        const rowLine = tiles.map((tile) => tile[lineIndex]).join(TILE_GAP);
        lines.push(truncateToWidth(rowLine, width, "…"));
      }

      if (row < GRID_ROWS - 1) lines.push("");
    }

    return lines;
  }
}
