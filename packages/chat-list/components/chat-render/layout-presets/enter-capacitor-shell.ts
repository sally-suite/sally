import type { ChatRenderLayoutConfig } from '../chat-render-layout';

/**
 * Sally enterprise chat in the Capacitor shell: history/new chat live in
 * ChatLayout header; tree view and token meter are omitted for narrow width.
 */
export const ENTER_CAPACITOR_SHELL_LAYOUT: ChatRenderLayoutConfig = {
  showConversationViewToggle: false,
  enableTreeLayout: false,
  showSessionTokenUsage: false,
  /** Only MCP in the 「+」menu; permission stays on the composer bar */
  composerCollapseLeadingActions: 1,
};