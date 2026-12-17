/**
 * 兼容薄层：运行状态已迁入 store/chat-core/run-store（zustand）。
 * 保留本模块的导入路径与导出 API，现有调用方零改动。
 *
 * @module store/agent-run-state
 */
export type { AgentRunState } from './chat-core/run-store';
export {
  updateAgentRunState,
  getAgentRunState,
  isSessionRunning,
  removeAgentRunState,
  subscribeAgentRunStates,
  useAgentRunStates,
} from './chat-core/run-store';
