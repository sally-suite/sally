import React from 'react';
import Thinking from 'chat-list/components/thinking-message';
import { IChatMessage } from 'chat-list/types/message';
import { ThinkingMessagePayload } from 'chat-list/types/message-payloads';
import Bubble from 'chat-list/components/bubble';

function isDeserializedReactNode(value: unknown): boolean {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  return typeof o.$$typeof !== 'undefined' || (typeof o.type !== 'undefined' && 'props' in o);
}

/** Recover thinking payload from legacy `card` messages (incl. JSON round-trip). */
export function thinkingPayloadFromMessage(msg: IChatMessage): ThinkingMessagePayload | null {
  if (msg.type === 'thinking' && msg.thinking) {
    return msg.thinking;
  }
  const node = msg.card ?? msg.content;
  if (!isDeserializedReactNode(node)) return null;
  const props = (node as { props?: ThinkingMessagePayload }).props;
  if (!props || typeof props.content !== 'string') return null;
  return {
    status: props.status ?? 'success',
    content: props.content,
    time: props.time,
    startTime: props.startTime,
  };
}

export interface StructuredMessageRenderProps {
  message: IChatMessage;
  /** Wrap thinking in bubble (document workspace style). */
  bubble?: boolean;
}

/**
 * Renders JSON-backed message types. Returns null if this message is not handled here.
 */
export default function StructuredMessageRender({
  message,
  bubble = true,
}: StructuredMessageRenderProps): React.ReactNode | null {
  const thinking = thinkingPayloadFromMessage(message);
  if (thinking) {
    const inner = <Thinking {...thinking} />;
    if (!bubble) return inner;
    return (
      <Bubble className="bubble" type="card">
        {inner}
      </Bubble>
    );
  }
  return null;
}
