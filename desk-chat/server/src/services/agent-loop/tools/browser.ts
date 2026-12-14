/**
 * Embedded browser tools (desk): navigate + snapshot via Main bridge.
 * @module services/agent-loop/tools/browser
 */

import { registerTool } from '../registry';
import {
  browserAct,
  browserNavigate,
  browserSnapshot,
  isBrowserBridgeAvailable,
} from '../../../lib/browser-bridge/client';
import { appendBrowserHistory } from '../../../lib/browser-history/store';
import { getProjectRoot } from './fs';

const BRIDGE_UNAVAILABLE_MSG =
  'Embedded browser bridge is not available. Use the Sally desktop app (not the web client), switch to a local project backend, add a Browser content source and open its panel, then fully quit and relaunch Sally so the local bridge starts. Do not use shell/open to substitute for browser_navigate.';

function requireSession(sessionId: string | undefined): string {
  const id = sessionId?.trim();
  if (!id) throw new Error('No agent session id');
  return id;
}

registerTool({
  definition: {
    name: 'browser_navigate',
    description:
      'Open a URL in the user\'s embedded Agent browser panel (same view they see in the Sally window). Only http/https. Appends to project browser/history.txt (URL + page title). Bookmarks live in browser/bookmarks.txt. Use browser_snapshot afterward to read page content.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full http or https URL to load.' },
      },
      required: ['url'],
    },
  },
  mode: 'server',
  execute: async (args, signal, _ui, ctx) => {
    void signal;
    if (!isBrowserBridgeAvailable()) {
      return `Error: ${BRIDGE_UNAVAILABLE_MSG}`;
    }
    const sessionId = requireSession(ctx?.sessionId);
    const url = String(args.url ?? '').trim();
    if (!url) return 'Error: url is required';
    try {
      const out = await browserNavigate(sessionId, url);
      const projectRoot = getProjectRoot();
      if (projectRoot) {
        const titleMatch = out.match(/\(([^)]+)\)/);
        await appendBrowserHistory(projectRoot, {
          url,
          title: titleMatch?.[1],
        }).catch(() => undefined);
      }
      return out;
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});

registerTool({
  definition: {
    name: 'browser_snapshot',
    description:
      'Capture the embedded page: URL, title, visible text, and numbered element refs (e1, e2, …). Call before browser_click / browser_type. Re-run after navigation.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  mode: 'server',
  execute: async (_args, signal, _ui, ctx) => {
    void signal;
    if (!isBrowserBridgeAvailable()) {
      return `Error: ${BRIDGE_UNAVAILABLE_MSG}`;
    }
    const sessionId = requireSession(ctx?.sessionId);
    try {
      return await browserSnapshot(sessionId);
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});

registerTool({
  definition: {
    name: 'browser_click',
    description:
      'Click an element in the embedded browser by ref from browser_snapshot (e.g. e3).',
    parameters: {
      type: 'object',
      properties: {
        ref: { type: 'string', description: 'Element ref from browser_snapshot.' },
      },
      required: ['ref'],
    },
  },
  mode: 'server',
  execute: async (args, signal, _ui, ctx) => {
    void signal;
    if (!isBrowserBridgeAvailable()) {
      return `Error: ${BRIDGE_UNAVAILABLE_MSG}`;
    }
    const sessionId = requireSession(ctx?.sessionId);
    const ref = String(args.ref ?? '').trim();
    if (!ref) return 'Error: ref is required';
    try {
      return await browserAct(sessionId, { action: 'click', ref });
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});

registerTool({
  definition: {
    name: 'browser_type',
    description:
      'Type text into an input or textarea in the embedded browser by ref from browser_snapshot. Optionally press Enter after typing.',
    parameters: {
      type: 'object',
      properties: {
        ref: { type: 'string', description: 'Element ref from browser_snapshot.' },
        text: { type: 'string', description: 'Text to enter.' },
        submit: { type: 'boolean', description: 'If true, press Enter after typing.' },
      },
      required: ['ref', 'text'],
    },
  },
  mode: 'server',
  execute: async (args, signal, _ui, ctx) => {
    void signal;
    if (!isBrowserBridgeAvailable()) {
      return `Error: ${BRIDGE_UNAVAILABLE_MSG}`;
    }
    const sessionId = requireSession(ctx?.sessionId);
    const ref = String(args.ref ?? '').trim();
    const text = String(args.text ?? '');
    if (!ref) return 'Error: ref is required';
    try {
      let out = await browserAct(sessionId, { action: 'fill', ref, text });
      if (args.submit) {
        out += `\n${await browserAct(sessionId, { action: 'press', key: 'Enter' })}`;
      }
      return out;
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});