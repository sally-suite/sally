/**
 * Embedded browser tools (desk): navigate + snapshot via Main bridge.
 * @module services/agent-loop/tools/browser
 */

import { registerTool } from '../registry';
import {
  browserNavigate,
  browserSnapshot,
  isBrowserBridgeAvailable,
} from '../../../lib/browser-bridge/client';

function requireSession(sessionId: string | undefined): string {
  const id = sessionId?.trim();
  if (!id) throw new Error('No agent session id');
  return id;
}

registerTool({
  definition: {
    name: 'browser_navigate',
    description:
      'Open a URL in the user\'s embedded Agent browser panel (same view they see in the Sally window). Only http/https. Use browser_snapshot afterward to read page content.',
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
      return 'Error: browser bridge unavailable (Sally desk embedded browser not running).';
    }
    const sessionId = requireSession(ctx?.sessionId);
    const url = String(args.url ?? '').trim();
    if (!url) return 'Error: url is required';
    try {
      return await browserNavigate(sessionId, url);
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});

registerTool({
  definition: {
    name: 'browser_snapshot',
    description:
      'Capture the current embedded browser page: URL, title, and visible text (truncated). Use after browser_navigate or when the user has the browser source open.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  mode: 'server',
  execute: async (_args, signal, _ui, ctx) => {
    void signal;
    if (!isBrowserBridgeAvailable()) {
      return 'Error: browser bridge unavailable (Sally desk embedded browser not running).';
    }
    const sessionId = requireSession(ctx?.sessionId);
    try {
      return await browserSnapshot(sessionId);
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});