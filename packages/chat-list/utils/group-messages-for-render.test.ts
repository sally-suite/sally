import {
  groupMessagesForRender,
  hasSubstantiveAssistantText,
  isTurnResultMessage,
} from './group-messages-for-render';
import { IChatMessage } from 'chat-list/types/message';

function msg(partial: Partial<IChatMessage> & Pick<IChatMessage, '_id'>): IChatMessage {
  return {
    role: 'assistant',
    type: 'text',
    position: 'left',
    mentions: [],
    ...partial,
  };
}

describe('groupMessagesForRender', () => {
  it('folds thinking and tools until final text', () => {
    const messages: IChatMessage[] = [
      msg({ _id: 'u1', role: 'user', content: 'hi', position: 'right' }),
      msg({ _id: 'th1', type: 'thinking', thinking: { status: 'success', content: 'plan' } }),
      msg({ _id: 't1', type: 'tool', tool: { status: 'success', name: 'shell' } }),
      msg({ _id: 'a1', type: 'text', content: 'Done.' }),
    ];
    const items = groupMessagesForRender(messages);
    expect(items).toHaveLength(3);
    expect(items[1].kind).toBe('process');
    expect(items[2].kind).toBe('message');
    if (items[2].kind === 'message') expect(items[2].message.content).toBe('Done.');
  });

  it('keeps thinking-only as plain messages', () => {
    const messages: IChatMessage[] = [
      msg({ _id: 'u1', role: 'user', content: 'hi', position: 'right' }),
      msg({ _id: 'th1', type: 'thinking', thinking: { status: 'success', content: 'plan' } }),
      msg({ _id: 'a1', type: 'text', content: 'Hello.' }),
    ];
    expect(groupMessagesForRender(messages).every((i) => i.kind === 'message')).toBe(true);
  });

  it('folds running thinking before tools appear', () => {
    const messages: IChatMessage[] = [
      msg({ _id: 'u1', role: 'user', content: 'hi', position: 'right' }),
      msg({ _id: 'th1', type: 'thinking', thinking: { status: 'running', content: '…' } }),
    ];
    expect(groupMessagesForRender(messages)[1].kind).toBe('process');
  });
});

describe('hasSubstantiveAssistantText', () => {
  it('ignores tool-only placeholders', () => {
    expect(hasSubstantiveAssistantText(msg({ _id: 'x', content: '(tool-only turn)' }))).toBe(false);
  });
});

describe('isTurnResultMessage', () => {
  it('matches assistant text, not tools', () => {
    expect(isTurnResultMessage(msg({ _id: 'x', content: '' }))).toBe(true);
    expect(
      isTurnResultMessage(msg({ _id: 't', type: 'tool', tool: { status: 'success', name: 'x' } })),
    ).toBe(false);
  });
});
