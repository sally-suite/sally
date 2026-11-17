/**
 * Enterprise build: same chat home as default, but sibling imports resolve to
 * `.enter` variants (mcp-manager, registry, chatContext, etc.).
 */
// Must target index.tsx; bare './index' resolves to this file under .enter.* priority.
export { default } from './index.tsx';