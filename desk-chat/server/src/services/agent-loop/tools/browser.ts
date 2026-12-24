/**
 * Embedded browser tools (desk): navigate + snapshot via Main bridge.
 * @module services/agent-loop/tools/browser
 */

import { registerTool } from '../registry';
import type { RunToolContext } from '../types';
import {
  browserAct,
  browserCloseSession,
  browserGetPageUrl,
  browserNavigate,
  browserSnapshot,
  isBrowserBridgeAvailable,
} from '../../../lib/browser-bridge/client';
import {
  browserPartitionForProject,
  validateBrowserNavigationUrl,
} from '../../../lib/browser-policy';
import { appendBrowserHistory } from '../../../lib/browser-history/store';
import { isBrowserRunApproved } from '../permissions';
import type { ApprovalRisk } from '../permissions';
import { getProjectRoot } from './fs';

const BRIDGE_UNAVAILABLE_MSG =
  'Embedded browser bridge is not available. Use the Sally desktop app (not the web client), switch to a local project backend, add a Browser content source and open its panel, then fully quit and relaunch Sally so the local bridge starts. Do not use shell/open to substitute for browser_navigate.';

function requireSession(sessionId: string | undefined): string {
  const id = sessionId?.trim();
  if (!id) throw new Error('No agent session id');
  return id;
}

/** In read-only permission mode, only navigate/snapshot/close are allowed. */
function browserInteractionBlocked(ctx: RunToolContext | undefined): string | null {
  const mode = ctx?.permissionMode ?? 'workspace-write';
  if (mode !== 'read-only') return null;
  return (
    'Error: the current session is in read-only mode. browser_click and browser_type are not allowed. ' +
    'Use browser_navigate and browser_snapshot to read pages, or ask the user to switch permission mode ' +
    '(e.g. Workspace write) if clicking or typing is required.'
  );
}

function bridgeOptions(ctx: RunToolContext | undefined) {
  return { partition: browserPartitionForProject(ctx?.projectId) };
}

function isSensitiveArg(args: Record<string, unknown>): boolean {
  return args.sensitive === true;
}

/**
 * Pause for the user to type account, password, or payment details in the page.
 * Does not execute the click or fill, and does not skip because of session-wide
 * "don't ask again" or full-access (those skip permission gates, not this handoff).
 */
async function promptSensitiveBrowserStep(
  ctx: RunToolContext | undefined,
  signal: AbortSignal,
  request: { tool: string; browserAction: string; browserUrl?: string },
): Promise<string> {
  if (!ctx?.requestApproval) {
    return (
      'Error: this step needs the user to enter it in the page, but the approval prompt is unavailable. ' +
      'Do not type passwords, account details, or payment data.'
    );
  }
  const decision = await ctx.requestApproval(
    {
      tool: request.tool,
      command: request.browserAction,
      cwd: request.browserUrl ?? '',
      reason:
        'This step needs an account, password, or payment detail. Enter it yourself in the page. The agent will not type or click it.',
      risk: 'write',
      browserAction: request.browserAction,
      browserUrl: request.browserUrl,
      browserSensitive: true,
    },
    signal,
  );
  if (decision === 'reject') {
    return (
      'Error: the user cancelled this step and did not confirm they entered it. ' +
      'Do not type passwords, account details, or payment data. Ask how to proceed.'
    );
  }
  return (
    'The user was asked to enter this in the page themselves. This click or typing was NOT performed. ' +
    'Do not call browser_type or browser_click to submit secrets. ' +
    'Use browser_snapshot to see the page, then continue only with non-sensitive actions.'
  );
}

async function ensureBrowserApproved(
  ctx: RunToolContext | undefined,
  signal: AbortSignal,
  request: {
    tool: string;
    browserAction: string;
    browserUrl?: string;
    reason: string;
    risk: ApprovalRisk;
  },
): Promise<string | null> {
  const mode = ctx?.permissionMode ?? 'workspace-write';
  if (mode === 'full-access') return null;
  if (mode === 'read-only') return 'Error: action not allowed in read-only mode.';
  if (!ctx?.requestApproval) return null;
  if (isBrowserRunApproved(ctx.sessionId)) return null;
  const decision = await ctx.requestApproval(
    {
      tool: request.tool,
      command: request.browserAction,
      cwd: request.browserUrl ?? '',
      reason: request.reason,
      risk: request.risk,
      browserAction: request.browserAction,
      browserUrl: request.browserUrl,
    },
    signal,
  );
  if (decision === 'reject') {
    return (
      `Error: the user rejected browser approval for: ${request.browserAction}. ` +
      'Ask how to proceed or use browser_snapshot only.'
    );
  }
  return null;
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
    const validation = validateBrowserNavigationUrl(url);
    if (!validation.ok) return `Error: ${validation.error}`;
    const navigateApproval = validation.needsApproval
      ? await ensureBrowserApproved(ctx, signal, {
          tool: 'browser_navigate',
          browserAction: `Navigate to ${validation.url}`,
          browserUrl: validation.url,
          reason: validation.reason,
          risk: validation.risk,
        })
      : null;
    if (navigateApproval) return navigateApproval;
    try {
      const out = await browserNavigate(sessionId, validation.url, bridgeOptions(ctx));
      const projectRoot = getProjectRoot();
      if (projectRoot) {
        const titleMatch = out.match(/\(([^)]+)\)/);
        await appendBrowserHistory(projectRoot, {
          url: validation.url,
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
      return await browserSnapshot(sessionId, bridgeOptions(ctx));
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});

registerTool({
  definition: {
    name: 'browser_click',
    description:
      'Click an element in the embedded browser by ref from browser_snapshot (e.g. e3). Not available in read-only permission mode. Runs immediately. Set sensitive true for login submit, payment confirm, or any control that would send account, password, or payment data — the click is not performed; the user is prompted to do it in the page.',
    parameters: {
      type: 'object',
      properties: {
        ref: { type: 'string', description: 'Element ref from browser_snapshot.' },
        sensitive: {
          type: 'boolean',
          description:
            'True only when this click submits or confirms account, password, or payment data. The click is not executed; the user is prompted to do it in the page. Omit or false for links, search, and ordinary buttons.',
        },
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
    const blocked = browserInteractionBlocked(ctx);
    if (blocked) return blocked;
    const sessionId = requireSession(ctx?.sessionId);
    const ref = String(args.ref ?? '').trim();
    if (!ref) return 'Error: ref is required';
    const pageUrl = await browserGetPageUrl(sessionId).catch(() => undefined);
    if (isSensitiveArg(args)) {
      return promptSensitiveBrowserStep(ctx, signal, {
        tool: 'browser_click',
        browserAction: `Needs you in the page before clicking ${ref}`,
        browserUrl: pageUrl,
      });
    }
    try {
      return await browserAct(sessionId, { action: 'click', ref }, bridgeOptions(ctx));
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});

registerTool({
  definition: {
    name: 'browser_close',
    description:
      'Hide the embedded Agent browser panel when finished browsing. Does not delete history or bookmarks. Call after you no longer need browser_snapshot or further clicks.',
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
      await browserCloseSession(sessionId);
      return 'Embedded browser hidden.';
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});

registerTool({
  definition: {
    name: 'browser_type',
    description:
      'Type text into an input or textarea in the embedded browser by ref from browser_snapshot. Optionally press Enter after typing. Not available in read-only permission mode. Search boxes and ordinary fields run immediately, including Enter. Set sensitive true for account, password, or payment fields — do not put the secret in text; nothing is typed, and the user is prompted to enter it in the page.',
    parameters: {
      type: 'object',
      properties: {
        ref: { type: 'string', description: 'Element ref from browser_snapshot.' },
        text: {
          type: 'string',
          description: 'Text to enter. Leave empty when sensitive is true; never put passwords or payment data here.',
        },
        submit: { type: 'boolean', description: 'If true, press Enter after typing. Does not by itself require approval.' },
        sensitive: {
          type: 'boolean',
          description:
            'True only for account, password, or payment fields. Nothing is typed; the user is prompted to enter it in the page. Omit or false for search and ordinary text.',
        },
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
    const blocked = browserInteractionBlocked(ctx);
    if (blocked) return blocked;
    const sessionId = requireSession(ctx?.sessionId);
    const ref = String(args.ref ?? '').trim();
    const text = String(args.text ?? '');
    if (!ref) return 'Error: ref is required';
    const pageUrl = await browserGetPageUrl(sessionId).catch(() => undefined);
    if (isSensitiveArg(args)) {
      return promptSensitiveBrowserStep(ctx, signal, {
        tool: 'browser_type',
        browserAction: `Needs you to type into ${ref} in the page`,
        browserUrl: pageUrl,
      });
    }
    try {
      let out = await browserAct(sessionId, { action: 'fill', ref, text }, bridgeOptions(ctx));
      if (args.submit) {
        out += `\n${await browserAct(sessionId, { action: 'press', key: 'Enter' }, bridgeOptions(ctx))}`;
      }
      return out;
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});