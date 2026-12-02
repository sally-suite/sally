/**
 * Memory-router path for enterprise project scope (aligns with main chat `#/p/:id`).
 * Register **before** `/:agent/*` so `p` is not mistaken for an agent slug.
 */
export const MEMORY_CHAT_PROJECT_PATH = '/p/:projectId/*';