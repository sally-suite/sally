/** Layout / chrome options for the shared chat render shell (not platform flags). */
export interface ChatRenderLayoutConfig {
  /** Floating linear ↔ tree control */
  showConversationViewToggle?: boolean;
  /** Split tree panel when conversation viewMode is tree */
  enableTreeLayout?: boolean;
  /** Token totals row under the composer */
  showSessionTokenUsage?: boolean;
  /** How many leading composer actions fold into the 「+」menu (MCP is first; use ≥1 to keep MCP in menu). */
  composerCollapseLeadingActions?: number;
}

type ChatRenderLayoutResolved = {
  showConversationViewToggle: boolean;
  enableTreeLayout: boolean;
  showSessionTokenUsage: boolean;
  composerCollapseLeadingActions: number;
};

const CHAT_RENDER_LAYOUT_DEFAULTS: ChatRenderLayoutResolved = {
  showConversationViewToggle: true,
  enableTreeLayout: true,
  showSessionTokenUsage: true,
  /** MCP is the first left action — always folded into 「+」menu by default */
  composerCollapseLeadingActions: 1,
};

export function resolveChatRenderLayout(
  partial?: ChatRenderLayoutConfig,
): ChatRenderLayoutResolved {
  return { ...CHAT_RENDER_LAYOUT_DEFAULTS, ...partial };
}