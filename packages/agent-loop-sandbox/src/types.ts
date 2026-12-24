/**
 * Per-run path sandbox for agent-loop tools (file_*, shell cwd, etc.).
 * Implementations differ between desk (workspace + optional project) and
 * enterprise (strict project confinement).
 */
export interface ResolvePathOptions {
  /**
   * Write semantics (file_edit / file_write / anything that may create files):
   * when a project root is set, relative paths ALWAYS resolve into the project
   * directory — the target may not exist yet, so no existence gating is
   * allowed. Read semantics keep the project-first-then-workspace fallback.
   */
  write?: boolean;
}

export interface PathSandbox {
  readonly workspaceRoot: string;
  getProjectRoot(): string | null;
  getShellCwd(): string;
  /** Extra writable roots configured for this run (desk: config.json extraWritableDirs; enterprise: extraRoots). */
  getExtraWritableRoots(): string[];
  /** Resolve a user/model-supplied path to an absolute filesystem path. */
  resolvePath(requestPath: string, options?: ResolvePathOptions): string;
}

export interface RunModelInfo {
  provider?: string;
  model: string;
}

export interface AgentRunStore {
  paths: PathSandbox;
  model: RunModelInfo;
}
