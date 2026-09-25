import { ChatPluginBase, DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import instruction from './prompt/instruction.md';
import sallyPng from 'chat-list/assets/img/sally.png';
import { dataRangeAnalyzeMixin } from 'chat-list/plugins/_mixins/sheet';
// import CardTools from 'chat-list/components/card-tools';
import React from 'react';
import ContextChat from 'chat-list/components/context-chat';
import { runAgentLoop, cancelAgentLoopRun, type AgentEvent } from 'chat-list/service/agent-loop';
import { getModel, getProvider } from 'chat-list/local/local';

/** Server-side agent loop switch (ported from DeepSeek Harness). Opt-in during migration: set localStorage sally-server-agent-loop=on to enable; default is the legacy frontend loop until tool migration completes. */
const useServerAgentLoop = () => localStorage.getItem('sally-server-agent-loop') === 'on';
// import mark from './mark.txt';

export class Start extends ChatPluginBase implements IChatPlugin {
  name = 'Sally';
  icon = sallyPng;
  // model = null;
  mode = 'chat';
  action = "sally";
  placeholder = "Message Sally";
  description = "Your AI Assistant";
  // introduce = i18n.t('common.wellcome_message', `Hi! I'm Sally, How can I assist you today?`);
  introduce = () => {
    return (
      <>
        {/* <CardTools introduction={''} /> */}
        {/* <CardAgents introduction={''} />
        <CardPrompts />
        <CardSkills /> */}
      </>
    );
  };
  instruction = instruction;
  fileConfig = {
    accept: {
      text: false,
      image: false
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  quickReplies = () => {


    return [
      // {
      //   code: 'test1',
      //   name: 'test1'
      // },
      // {
      //   code: 'test2',
      //   name: 'test2'
      // }
    ];
  };
  onQuickReply = async () => {
    // const { appendMsg, setPlugins, plugins } = this.context;
    // appendMsg(this.buildChatMessage(mark, 'text'))
  };
  tools: any[] = ['run_cli', 'wiki', 'markdown_to_word', 'create_slide', 'file_read', 'file_write', 'file_insert', 'file_replace', 'file_delete', 'file_mkdir', 'file_grep', 'file_map', 'analyze_image', 'pdf_to_image'];
  agents: any[] = ['vision'];
  initialize = false;
  renderMessageContext = (context: string, items?: DataContextItem[]) => {
    return (
      <ContextChat content={context} items={items} />
    );
  };
  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugins, showMessage, appendMsg, updateMsg, setStatus } = this.context;
    // const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.content) {
      return;
    }

    // ── Server-side agent loop (DeepSeek Harness port) ──
    if (useServerAgentLoop()) {
      try {
        await this.runServerAgentLoop(message);
        return;
      } catch (error) {
        console.error('[sally-chat] server agent loop failed, falling back to frontend loop', error);
        showMessage?.(`Server agent loop failed: ${String((error as any)?.message ?? error)}. Falling back to local loop.`);
      } finally {
        setTyping(false);
        setStatus?.('done');
      }
    }

    return await super.onReceive(message);
  };

  /**
   * One turn on the server loop: stream AgentEvents and map them onto the
   * chat UI — text deltas stream into one assistant bubble, tool calls render
   * as 'tool' cards that update in place when the result arrives.
   */
  runServerAgentLoop = async (message: IChatMessage) => {
    const { setTyping, setStatus, appendMsg, updateMsg, chat, model: ctxModel, provider: ctxProvider } = this.context;
    setTyping(true);
    setStatus('typing');

    // Resolve model/provider the same way service/message.desk.ts does:
    // context (useModel state) first, local store as fallback.
    const model = ctxModel || await getModel();
    const provider = ctxProvider || await getProvider();

    // History: prior memory (text turns only) + the current user input.
    const history = (this.memory || [])
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.length > 0)
      .slice(-20)
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content as string }));
    history.push({ role: 'user', content: String(message.content) });

    // Streaming assistant bubble: append once, then update in place.
    let textId: string | undefined = '';
    let textBuffer = '';
    const flushText = () => {
      const content = textBuffer || '...';
      if (!textId) {
        const msg = this.buildChatMessage(content, 'text');
        appendMsg(msg);
        textId = msg._id;
      } else {
        updateMsg(textId, { ...this.buildChatMessage(content, 'text'), _id: textId } as any);
      }
    };

    // Tool cards: one bubble per call, updated to its result.
    const toolCards = new Map<string, string>();

    const onEvent = (event: AgentEvent) => {
      switch (event.type) {
        case 'reasoning.delta':
          // v1: reasoning stays in the trace; surfaced later in a thinking card.
          break;
        case 'message.delta':
          textBuffer += event.payload?.delta ?? '';
          flushText();
          break;
        case 'message.complete':
          textBuffer = event.payload?.content ?? textBuffer;
          flushText();
          break;
        case 'tool.call': {
          const { callId, name, arguments: args } = event.payload;
          const msg = this.buildChatMessage(`🔧 ${name}\n${typeof args === 'string' ? args : JSON.stringify(args)}`, 'tool');
          appendMsg(msg);
          toolCards.set(callId, msg._id);
          break;
        }
        case 'tool.result': {
          const { callId, name, content, isError, durationMs } = event.payload;
          const id = toolCards.get(callId);
          const summary = String(content).slice(0, 500);
          const text = `${isError ? '❌' : '✅'} ${name} (${durationMs}ms)\n${summary}`;
          if (id) {
            updateMsg(id, { ...this.buildChatMessage(text, 'tool'), _id: id } as any);
          }
          break;
        }
        case 'error':
          showMessage?.(`Agent error: ${event.payload?.message ?? 'unknown'}`);
          break;
        case 'loop.done': {
          const { reason, content } = event.payload ?? {};
          if (reason === 'completed' && content) {
            textBuffer = content;
            flushText();
          } else if (reason !== 'completed') {
            showMessage?.(`Agent stopped: ${reason}`);
          }
          // Record the final turn into memory so subsequent runs carry context.
          if (history.length >= 2) {
            const prevUser = history[history.length - 2];
            this.push({ role: 'user', content: prevUser.content });
          }
          this.push({ role: 'assistant', content: textBuffer });
          break;
        }
        default:
          break;
      }
    };

    try {
      await runAgentLoop({
        sessionId: chat?.id ? String(chat.id) : `sally-${Date.now()}`,
        instruction: this.instruction,
        messages: history,
        tools: [],
        ...(model ? { model } : {}),
        ...(provider ? { provider } : {}),
      }, { onEvent });
    } finally {
      setTyping(false);
      setStatus('done');
    }
  };

  /** Cancel the server-side run for the current chat session. */
  cancelServerAgentLoop = async () => {
    const { chat } = this.context;
    if (chat?.id) {
      await cancelAgentLoopRun(String(chat.id));
    }
  };
}

export default new Start(dataRangeAnalyzeMixin);
