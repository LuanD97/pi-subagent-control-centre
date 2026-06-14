import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseFrontmatter } from "@earendil-works/pi-coding-agent";

export interface AgentDefinition {
  runtimeName: string;
  shortName: string;
  packageName?: string;
  model?: string;
  tools?: string[];
  basePrompt: string;
  source: "project" | "user";
  filePath: string;
}

function listMarkdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  return entries
    .filter((entry) => (entry.isFile() || entry.isSymbolicLink()) && entry.name.endsWith(".md"))
    .map((entry) => path.join(dir, entry.name));
}

function loadAgentFile(filePath: string, source: "project" | "user"): AgentDefinition | null {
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

export function discoverAgents(cwd: string): AgentDefinition[] {
  const projectDir = nearestProjectAgentsDir(cwd);
  const userDirs = [path.join(os.homedir(), ".pi", "agents"), path.join(os.homedir(), ".pi", "agent", "agents")];

  const map = new Map<string, AgentDefinition>();

  if (projectDir) {
    for (const filePath of listMarkdownFiles(projectDir)) {
      const agent = loadAgentFile(filePath, "project");
      if (agent) map.set(agent.runtimeName, agent);
    }
  }

  for (const dir of userDirs) {
    for (const filePath of listMarkdownFiles(dir)) {
      const agent = loadAgentFile(filePath, "user");
      if (!agent) continue;
      if (!map.has(agent.runtimeName)) map.set(agent.runtimeName, agent);
    }
  }

  return Array.from(map.values());
}

export function resolveAssignment(assignment: string, agents: AgentDefinition[]): AgentDefinition | null {
  const exact = agents.find((agent) => agent.runtimeName === assignment);
  if (exact) return exact;

  const shortMatches = agents.filter((agent) => agent.shortName === assignment);
  if (shortMatches.length === 1) return shortMatches[0];

  return null;
}

export function sortAgentsForPicker(agents: AgentDefinition[]): AgentDefinition[] {
  return [...agents].sort((left, right) => {
    if (left.source !== right.source) {
      if (left.source === "project") return -1;
      if (right.source === "project") return 1;
    }

    const byShortName = left.shortName.localeCompare(right.shortName);
    if (byShortName !== 0) return byShortName;

    return left.runtimeName.localeCompare(right.runtimeName);
  });
}

export function formatAgentPickerLabel(agent: AgentDefinition): string {
  return `${agent.runtimeName} [${agent.source}]`;
}
