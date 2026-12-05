import { AsyncLocalStorage } from 'node:async_hooks';
import type { AgentRunStore, RunModelInfo } from './types';
import type { PathSandbox } from './types';

const storage = new AsyncLocalStorage<AgentRunStore>();

/** Run async work with per-run path + model context (safe for concurrent loops). */
export function runInAgentContext<T>(store: AgentRunStore, fn: () => T): T {
  return storage.run(store, fn);
}

export function getAgentRunStore(): AgentRunStore | undefined {
  return storage.getStore();
}

export function getAgentPathSandbox(): PathSandbox {
  const store = storage.getStore();
  if (!store) {
    throw new Error('agent-loop: path sandbox used outside runInAgentContext');
  }
  return store.paths;
}

export function getAgentRunModel(fallbackModel: string): RunModelInfo {
  const store = storage.getStore();
  if (!store) {
    return { model: fallbackModel };
  }
  return store.model;
}
