/**
 * Enterprise (enter) build: no Local/Cloud switch — the context bar only
 * offers the project list and file selector against the enterprise backend.
 * NOTE: must import the `-base` file; importing `.../composer-context-bar`
 * here would resolve back to this very file (webpack `.enter.tsx` extension
 * priority) and cause an infinite self-import loop (OOM at build/runtime).
 */
export { default } from 'chat-list/components/chat-render/composer-context-bar-base';
