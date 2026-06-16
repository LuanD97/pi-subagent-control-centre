import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createRequire } from "node:module";
import type { AssignmentScope } from "./policies.ts";

export type AgentSource = "project" | "user" | "builtin";

export interface AgentDefinition {
  runtimeName: string;
  shortName: string;
  packageName?: string;
  model?: string;
  tools?: string[];
  basePrompt: string;
  source: AgentSource;
  filePath: string;
}

export interface AgentDiscoveryOptions {
  scope?: AssignmentScope;
  preferProject?: boolean;
}

const require = createRequire(import.meta.url);

function parseFrontmatter(content: string): { frontmatter: Record<string, string>; body: string } {
  const trimmed = content.replace(/^\uFEFF/, "");
  const lines = trimmed.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") {
    return { frontmatter: {}, body: trimmed };
  }

  let index = 1;
  const frontmatterLines: string[] = [];
  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === "---") {
      index += 1;
      break;
    }
    frontmatterLines.push(line);
    index += 1;
  }

  const frontmatter: Record<string, string> = {};
  for (const line of frontmatterLines) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) continue;
    frontmatter[match[1]] = match[2].trim();
  }

  return {
    frontmatter,
    body: lines.slice(index).join("\n"),
  };
}

function listMarkdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];

  const files: string[] = [];
  const stack = [dir];

  while (stack.length > 0) {
    const current = stack.pop()!;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }

      if ((entry.isFile() || entry.isSymbolicLink()) && entry.name.endsWith(".md")) {
        files.push(fullPath);
      }
    }
  }

  return files;
}

function loadAgentFile(filePath: string, source: AgentSource): AgentDefinition | null {
  let content: string;
  try {
    content = fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }

  const { frontmatter, body } = parseFrontmatter<Record<string, string>>(content);
  const shortName = frontmatter.name?.trim();
  if (!shortName) return null;

  const packageName = frontmatter.package?.trim() || undefined;
  const runtimeName = packageName ? `${packageName}.${shortName}` : shortName;
  const tools = frontmatter.tools
    ?.split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return {
    runtimeName,
    shortName,
    packageName,
    model: frontmatter.model?.trim() || undefined,
    tools,
    basePrompt: body.trim(),
    source,
    filePath,
  };
}

function nearestProjectAgentsDir(cwd: string): string | null {
  let current = cwd;
  while (true) {
    const candidate = path.join(current, ".pi", "agents");
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) return candidate;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

function resolveBuiltinAgentsDir(): string | null {
  const candidateDirs = [
    path.join(os.homedir(), ".pi", "agent", "npm", "node_modules", "pi-subagents", "agents"),
    path.join(os.homedir(), ".pi", "npm", "node_modules", "pi-subagents", "agents"),
  ];

  try {
    const packageJson = require.resolve("pi-subagents/package.json");
    candidateDirs.unshift(path.join(path.dirname(packageJson), "agents"));
  } catch {
    // ignore; fall back to known Pi install paths
  }

  for (const dir of candidateDirs) {
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) return dir;
  }

  return null;
}

function shouldIncludeSource(source: "project" | "user", scope: AssignmentScope): boolean {
  if (scope === "both") return true;
  return source === scope;
}

function collectAgentsForSource(dir: string | null, source: AgentSource): AgentDefinition[] {
  if (!dir) return [];
  return listMarkdownFiles(dir)
    .map((filePath) => loadAgentFile(filePath, source))
    .filter((agent): agent is AgentDefinition => agent != null);
}

function mergeByPreference(...groups: AgentDefinition[][]): AgentDefinition[] {
  const map = new Map<string, AgentDefinition>();

  for (const group of groups) {
    for (const agent of group) {
      if (!map.has(agent.runtimeName)) map.set(agent.runtimeName, agent);
    }
  }

  return Array.from(map.values());
}

export function hasBuiltinAgentPack(): boolean {
  return resolveBuiltinAgentsDir() != null;
}

export function discoverAgents(cwd: string, options?: AgentDiscoveryOptions): AgentDefinition[] {
  const scope = options?.scope ?? "both";
  const preferProject = options?.preferProject ?? true;

  const projectDir = nearestProjectAgentsDir(cwd);
  const userDirs = [path.join(os.homedir(), ".pi", "agents"), path.join(os.homedir(), ".pi", "agent", "agents")];
  const builtinDir = resolveBuiltinAgentsDir();

  const projectAgents = shouldIncludeSource("project", scope)
    ? collectAgentsForSource(projectDir, "project")
    : [];

  const userAgents = shouldIncludeSource("user", scope)
    ? userDirs.flatMap((dir) => collectAgentsForSource(dir, "user"))
    : [];

  const builtinAgents = collectAgentsForSource(builtinDir, "builtin");

  return preferProject
    ? mergeByPreference(projectAgents, userAgents, builtinAgents)
    : mergeByPreference(userAgents, projectAgents, builtinAgents);
}

export function resolveAssignment(assignment: string, agents: AgentDefinition[]): AgentDefinition | null {
  const exact = agents.find((agent) => agent.runtimeName === assignment);
  if (exact) return exact;

  const shortMatches = agents.filter((agent) => agent.shortName === assignment);
  if (shortMatches.length === 1) return shortMatches[0];

  return null;
}

export function sortAgentsForPicker(agents: AgentDefinition[]): AgentDefinition[] {
  const rank: Record<AgentSource, number> = {
    project: 0,
    user: 1,
    builtin: 2,
  };

  return [...agents].sort((left, right) => {
    if (left.source !== right.source) {
      return rank[left.source] - rank[right.source];
    }

    const byShortName = left.shortName.localeCompare(right.shortName);
    if (byShortName !== 0) return byShortName;

    return left.runtimeName.localeCompare(right.runtimeName);
  });
}

export function formatAgentPickerLabel(agent: AgentDefinition): string {
  return `${agent.runtimeName} [${agent.source}]`;
}
