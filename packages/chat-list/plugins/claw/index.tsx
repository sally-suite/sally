import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import React from 'react';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce';
import CardPrompts from 'chat-list/components/card-prompts';

export class Claw extends ChatPluginBase implements IChatPlugin {
  name = 'Claw';
  icon = sallyPng;
  action = "claw";
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');
  description = "Your AI Assistant, powered by GPT.";
  introduce = () => (
    <>
      <CardIntroduce />
      <CardPrompts />
    </>
  );
  instruction = instruction;
  fileConfig = {
    accept: { text: true, image: true, xlsx: false },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: false,
  };
  quickReplies = () => [];
  onQuickReply = async (item: QuickReplyItem) => item;
  tools: any[] = [];
  agents: any[] = [];

  // ---- WebSocket 连接复用 ----
  private ws: WebSocket | null = null;
  // idempotencyKey -> delta 回调
  private streamCallbacks = new Map<string, (delta: string | null) => void>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  private connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        resolve();
        return;
      }

      const ws = new WebSocket('ws://127.0.0.1:18789');

      ws.onopen = () => {
        console.log('[Claw] Gateway connected');
        this.ws = ws;
        resolve();
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (
          msg.type === 'event' &&
          msg.event === 'agent' &&
          msg.payload?.stream === 'assistant'
        ) {
          const { runId, data } = msg.payload;
          const cb = this.streamCallbacks.get(runId);
          if (!cb) return;

          if (data?.delta) {
            cb(data.delta);
          }
          // 最后一帧：有 text 但无 delta，通知完成
          if (!data?.delta && data?.text !== undefined) {
            cb(null); // null 表示结束
            this.streamCallbacks.delete(runId);
          }
        }
      };

      ws.onerror = (e) => {
        console.error('[Claw] WebSocket error', e);
        reject(new Error('无法连接到 OpenClaw Gateway（ws://127.0.0.1:18789）'));
      };

      ws.onclose = () => {
        console.warn('[Claw] Gateway disconnected, will retry in 3s');
        this.ws = null;
        // 断线后 3 秒自动重连
        this.reconnectTimer = setTimeout(() => this.connect().catch(() => {}), 3000);
      };
    });
  }

  onLoad = async () => {
    console.log('[Claw] plugin loaded');
    await this.connect().catch((err) => {
      console.warn('[Claw] Initial connect failed:', err.message);
    });
  };

  private sendMessage(userText: string, onDelta: (delta: string | null) => void): void {
    const idempotencyKey = crypto.randomUUID();
    this.streamCallbacks.set(idempotencyKey, onDelta);

    this.ws!.send(JSON.stringify({
      type: 'req',
      id: crypto.randomUUID(),
      method: 'chat.send',
      params: {
        sessionKey: 'agent:main:main',
        message: userText,
        deliver: false,
        idempotencyKey,
      }
    }));
  }

  onReceive = async (message: IChatMessage) => {
    const { setTyping, appendMsg, updateMsg } = this.context;

    setTyping(true);
    const resMsg = this.buildChatMessage('', 'text');
    appendMsg(resMsg);
    resMsg.content = '';

    try {
      // 确保连接可用
      await this.connect();

      await new Promise<void>((resolve, reject) => {
        this.sendMessage(message.content as string, (delta) => {
          if (delta === null) {
            // 流结束
            resolve();
          } else {
            resMsg.content += delta;
            updateMsg(resMsg._id, resMsg);
          }
        });
      });
    } catch (err: any) {
      resMsg.content = `❌ 连接 OpenClaw 失败：${err.message}\n\n请确认本地已运行 \`openclaw gateway\``;
      updateMsg(resMsg._id, resMsg);
    } finally {
      setTyping(false);
    }
  };
}

export default new Claw();