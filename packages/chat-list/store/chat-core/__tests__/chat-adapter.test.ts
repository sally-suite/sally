import { describe, expect, it } from 'vitest';
import { bindChatActions, chatActions } from 'chat-list/store/chat-adapter';

describe('chat-adapter · chatActions 代理', () => {
  it('读取时转发到最新一次 bind 的 context，且代理引用稳定', () => {
    const send1 = () => 'a';
    const send2 = () => 'b';
    bindChatActions({ sendMsg: send1, docType: 'chat' } as any);
    expect(chatActions.sendMsg).toBe(send1);
    expect(chatActions.docType).toBe('chat');

    bindChatActions({ sendMsg: send2, docType: 'sheet' } as any);
    expect(chatActions.sendMsg).toBe(send2);
    expect(chatActions.docType).toBe('sheet');
  });

  it('未绑定时属性为 undefined（不抛错）', () => {
    expect(() => chatActions.sendMsg).not.toThrow();
  });
});
