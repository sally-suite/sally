import { IChatMessage } from 'chat-list/types/message';
import { thinkingPayloadFromMessage } from 'chat-list/components/structured-message-render';

export type RenderChatItem =
  | { kind: 'message'; message: IChatMessage }
  | {
      kind: 'process';
      id: string;
      messages: IChatMessage[];
      hasFinalAnswerAfter: boolean;
    };

function assistantTextContent(msg: IChatMessage): string {
  return String(msg.content ?? msg.text ?? '').trim();
}

/** Substantive reply (skips placeholders). Grouping uses `isTurnResultMessage` instead. */
export function hasSubstantiveAssistantText(msg: IChatMessage): boolean {
  if (msg.role !== 'assistant') return false;
  if (msg.type !== 'text' && msg.type !== undefined) return false;
  const c = assistantTextContent(msg);
  if (!c || c === '...' || c === '(tool-only turn)') return false;
  return true;
}

export function isThinkingMessage(msg: IChatMessage): boolean {
  return msg.type === 'thinking' || Boolean(thinkingPayloadFromMessage(msg));
}

/** Last assistant text in a folded turn; stays visible outside the task block. */
export function isTurnResultMessage(msg: IChatMessage): boolean {
  if (msg.role !== 'assistant') return false;
  if (msg.type === 'tool' || isThinkingMessage(msg)) return false;
  if (msg.type === 'typing' || msg.type === 'progress') return false;
  if (msg.type === 'card' || msg.type === 'file' || msg.type === 'parts' || msg.type === 'email') return false;
  return msg.type === 'text' || msg.type === undefined;
}

function isEphemeralStatus(msg: IChatMessage): boolean {
  return msg.type === 'typing' || msg.type === 'progress';
}

function isHardBreakMessage(msg: IChatMessage): boolean {
  if (msg.type === 'card' && !isThinkingMessage(msg)) return true;
  if (msg.type === 'file' || msg.type === 'parts' || msg.type === 'email') return true;
  if (msg.role === 'user') return true;
  return false;
}

function shouldFoldSegmentAsTask(body: IChatMessage[]): boolean {
  if (body.some((m) => m.type === 'tool')) return true;
  if (blockHasRunning(body)) return true;
  return false;
}

function renderAssistantSegment(segment: IChatMessage[]): RenderChatItem[] {
  if (!segment.length) return [];

  const items: RenderChatItem[] = [];
  const statusTail = segment.filter(isEphemeralStatus);
  const body = segment.filter((m) => !isEphemeralStatus(m));

  if (!shouldFoldSegmentAsTask(body)) {
    for (const m of body) items.push({ kind: 'message', message: m });
    for (const m of statusTail) items.push({ kind: 'message', message: m });
    return items;
  }

  let resultIdx = -1;
  for (let i = body.length - 1; i >= 0; i--) {
    if (isTurnResultMessage(body[i])) {
      resultIdx = i;
      break;
    }
  }

  const processMsgs = resultIdx >= 0 ? body.slice(0, resultIdx) : [...body];
  if (processMsgs.length > 0) {
    const firstId = processMsgs[0]._id ?? `process-${processMsgs.length}`;
    items.push({
      kind: 'process',
      id: `process-${firstId}`,
      messages: processMsgs,
      hasFinalAnswerAfter: resultIdx >= 0,
    });
  }

  if (resultIdx >= 0) {
    items.push({ kind: 'message', message: body[resultIdx] });
    for (let i = resultIdx + 1; i < body.length; i++) {
      items.push({ kind: 'message', message: body[i] });
    }
  }

  for (const m of statusTail) items.push({ kind: 'message', message: m });
  return items;
}

export function groupMessagesForRender(messages: IChatMessage[]): RenderChatItem[] {
  const items: RenderChatItem[] = [];
  let segment: IChatMessage[] = [];

  const flushSegment = () => {
    items.push(...renderAssistantSegment(segment));
    segment = [];
  };

  for (const msg of messages) {
    if (msg.role === 'user') {
      flushSegment();
      items.push({ kind: 'message', message: msg });
      continue;
    }
    if (isHardBreakMessage(msg)) {
      flushSegment();
      items.push({ kind: 'message', message: msg });
      continue;
    }
    segment.push(msg);
  }
  flushSegment();

  return items;
}

export function countThinkingInBlock(msgs: IChatMessage[]): number {
  return msgs.filter(isThinkingMessage).length;
}

export function countToolsInBlock(msgs: IChatMessage[]): number {
  return msgs.filter((m) => m.type === 'tool').length;
}

export function blockHasRunning(msgs: IChatMessage[]): boolean {
  return msgs.some((m) => {
    if (m.type === 'tool') return m.tool?.status === 'running';
    const th = thinkingPayloadFromMessage(m);
    if (th) return th.status === 'running';
    return false;
  });
}

export function blockTotalToolDurationMs(msgs: IChatMessage[]): number {
  return msgs.reduce((acc, m) => {
    if (m.type === 'tool' && m.tool?.durationMs != null) {
      return acc + m.tool.durationMs;
    }
    return acc;
  }, 0);
}

export function blockTaskDurationMs(msgs: IChatMessage[]): number {
  const toolSum = blockTotalToolDurationMs(msgs);
  const stamps = msgs
    .map((m) => m.createdAt)
    .filter((t): t is number => typeof t === 'number' && t > 0);
  if (stamps.length >= 2) {
    const wall = Math.max(...stamps) - Math.min(...stamps);
    return Math.max(toolSum, wall);
  }
  return toolSum;
}
