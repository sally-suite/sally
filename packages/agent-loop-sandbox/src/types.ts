/**
 * Per-run path sandbox for agent-loop tools (file_*, shell cwd, etc.).
 * Implementations differ between desk (workspace + optional project) and
 * enterprise (strict project confinement).
 */
export interface PathSandbox {
  readonly workspaceRoot: string;
  getProjectRoot(): string | null;
  getShellCwd(): string;
  /** Resolve a user/model-supplied path to an absolute filesystem path. */
  resolvePath(requestPath: string): string;
}

export interface RunModelInfo {
  provider?: string;
  model: string;
}

export interface AgentRunStore {
  paths: PathSandbox;
  model: RunModelInfo;
}
