import { ChatPluginBase, DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import instruction from './prompt/instruction.md';
import sallyPng from 'chat-list/assets/img/sally.png';
import { dataRangeAnalyzeMixin } from 'chat-list/plugins/_mixins/sheet';
// import CardTools from 'chat-list/components/card-tools';
import React from 'react';
import ContextChat from 'chat-list/components/context-chat';
import { runAgentLoop, cancelAgentLoopRun, listAgentLoopRuns, getAgentLoopTrace, type AgentEvent } from 'chat-list/service/agent-loop';
import { getModel, getProvider } from 'chat-list/local/local';
import CardMarkdownToWord from 'chat-list/components/card-markdown-to-word';
import { registerServerCard, getServerCard } from 'chat-list/components/card-registry';
import { summarizeToolArgs } from 'chat-list/components/tool-message/summary';
import i18n from 'chat-list/locales/i18n';

// Server-pushed UI cards (ui.card events). Register new cards here as
// server-side tools adopt ui.showCard.
registerServerCard('markdown_to_word', ({ data }) => (
  <CardMarkdownToWord
    filePath={data.filePath}
    fileName={data.fileName}
    content={data.content}
  />
));

/** Server-side agent loop switch (ported from DeepSeek Harness). Opt-in during migration: set localStorage sally-server-agent-loop=on to enable; default is the legacy frontend loop until tool migration completes. */
// const useServerAgentLoop = () => localStorage.getItem('sally-server-agent-loop') === 'on';
const useServerAgentLoop = () => true;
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
  /** True while the server-side agent loop is running for this conversation (one live run per session). */
  serverRunInFlight = false;
  /** True between a user-initiated stop and the next run start; suppresses legacy-loop fallback. */
  serverRunCancelled = false;

  /** Stable session id shared by runs, cancel and trace replay. */
  getServerSessionId = (): string => {
    const conversationId = (this as any).conversationId || this.context.chat?.id;
    return conversationId ? String(conversationId) : 'sally-default';
  };

  /**
   * Catch up on background runs: replay the latest trace and render its final
   * answer if it is not already on screen (e.g. the user switched away while
   * the run was executing, or reloaded the page).
   */
  syncServerTrace = async () => {
    try {
      const sessionId = this.getServerSessionId();
      const runs = await listAgentLoopRuns(sessionId);
      if (runs.length === 0) return;
      const events = await getAgentLoopTrace(sessionId, runs[0]);
      const done = events.filter((e) => e.type === 'loop.done').at(-1);
      // Only replay clean completions; max-steps/aborted wrap-up content was
      // already shown live when that run ended.
      if (done?.payload?.reason !== 'completed') return;
      const content = String(done.payload?.content ?? '').trim();
      if (!content) return;
      // Only catch up when memory has no record of this answer (i.e. it
      // finished in the background while we were away).
      const lastAssistant = [...(this.memory || [])].reverse().find((m) => m.role === 'assistant');
      if (lastAssistant && String(lastAssistant.content).trim() === content) return;
      const { appendMsg } = this.context;
      appendMsg(this.buildChatMessage(content, 'text'));
      this.push({ role: 'assistant', content });
    } catch (error) {
      // Replay is best-effort; never block the turn.
      console.warn('[sally-chat] trace sync skipped', error);
    }
  };

  renderMessageContext = (context: string, items?: DataContextItem[]) => {
    return (
      <ContextChat content={context} items={items} />
    );
  };
  onReceive = async (message: IChatMessage) => {
    console.log('[sally-chat] onReceive', message);
    const { setTyping, plugins, showMessage, appendMsg, updateMsg, setStatus } = this.context;
    // const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.content) {
      return;
    }

    // ── Server-side agent loop (DeepSeek Harness port, opt-in) ──
    if (useServerAgentLoop()) {
      const text = String(message.content).trim().toLowerCase();

      // One live run per session: reject concurrent sends, allow "stop" to cancel.
      if (this.serverRunInFlight) {
        if (text === 'stop' || text === '停止') {
          this.serverRunCancelled = true;
          await this.cancelServerAgentLoop();
          appendMsg(this.buildChatMessage(i18n.t('agent:agent_loop.cancelled', 'Agent run cancelled.'), 'text'));
        } else {
          appendMsg(this.buildChatMessage(i18n.t('agent:agent_loop.still_running', 'Agent is still running in this conversation. Wait for it to finish, or send "stop" to cancel.'), 'text'));
        }
        return;
      }

      try {
        // Catch up on runs that finished in the background since last turn.
        await this.syncServerTrace();
        this.serverRunInFlight = true;
        this.serverRunCancelled = false;
        await this.runServerAgentLoop(message);
        return;
      } catch (error) {
        // User-initiated stop (UI button or window.abort): the server run was
        // cancelled via /cancel; nothing else to do.
        if ((error as any)?.name === 'AbortError' || this.serverRunCancelled) {
          console.log('[sally-chat] server run aborted by user');
          return;
        }
        // Debug mode: never fall back to the frontend loop — surface the
        // failure instead so server-side issues are not masked.
        console.error('[sally-chat] server agent loop failed', error);
        appendMsg(this.buildChatMessage(i18n.t('agent:agent_loop.run_failed', `Server agent loop failed: ${String((error as any)?.message ?? error)}`), 'text'));
        return;
      } finally {
        this.serverRunInFlight = false;
        setTyping(false);
        setStatus?.('done');
      }
    }

    return await super.onReceive(message);
  };

  /**
   * UI stop button (composer onStop) → plugin.stop. During a server run this
   * must cancel the server-side loop too, otherwise only the SSE connection
   * dies and the run keeps consuming tokens in the background.
   *
   * NOTE: ChatPluginBase.stop is an instance field (not on the prototype), so
   * `super.stop()` compiles to undefined here; the base body is inlined below.
   */
  stop = () => {
    if (this.serverRunInFlight) {
      this.serverRunCancelled = true;
      // Fire-and-forget: POST /agent-loop/cancel aborts the loop's AbortController.
      this.cancelServerAgentLoop().catch((error) => {
        console.warn('[sally-chat] server run cancel failed', error);
      });
    }
    // ── base stop body (ChatPluginBase.stop, inlined) ──
    if (window.abort) {
      window.abort();
    }
    if (this.abort) {
      this.abort();
    }
    if (this._typingTimer) {
      clearTimeout(this._typingTimer);
      this._typingTimer = null;
    }
    if (this.context?.setTyping) {
      this.context.setTyping(false);
    }
  };

  /**
   * One turn on the server loop: stream AgentEvents and map them onto the
   * chat UI — text deltas stream into one assistant bubble, tool calls render
   * as 'tool' cards that update in place when the result arrives.
   */
  runServerAgentLoop = async (message: IChatMessage) => {
    const { setTyping, setStatus, appendMsg, updateMsg, chat, showMessage, model: ctxModel, provider: ctxProvider } = this.context;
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
    // Attach per-message context (dataContextItems, set by the store on send)
    // to the user turn so it is visible in the trace and to the model.
    const userContent = message.context
      ? `${String(message.content)}\n\n(For reference:\n<context>\n${message.context}\n</context>)`
      : String(message.content);
    history.push({ role: 'user', content: userContent });

    // Streaming assistant bubble: append once, then update in place.
    // A tool call "closes" the current bubble (textId reset) so the final
    // reply after the tools appends as a NEW bubble below the tool cards —
    // reusing the pre-tool bubble would update it in place, visually
    // inserting the final answer above the tool messages.
    let textId: string | undefined = '';
    let textBuffer = '';
    const flushText = () => {
      // Nothing to show yet: skip instead of appending a '...' placeholder
      // bubble (e.g. empty message.complete chunks around tool calls).
      if (!textBuffer.trim()) {
        return;
      }
      const content = textBuffer;
      if (!textId) {
        const msg = this.buildChatMessage(content, 'text');
        appendMsg(msg);
        textId = msg._id;
      } else {
        updateMsg(textId, { ...this.buildChatMessage(content, 'text'), _id: textId } as any);
      }
    };

    // Tool cards: one bubble per call, updated to its result. The handle now
    // carries structured ToolMessageMeta (name/args/result) for the
    // collapsible ToolMessage row.
    const toolCards = new Map<string, { setMeta: (m: any) => void; succeeded: (r?: string, ms?: number) => void; failed: (e: string) => void }>();

    /** Close any still-open tool cards so no spinner outlives the run. */
    const finalizeToolCards = (why: string) => {
      for (const [, handle] of toolCards) {
        handle.failed?.(why);
      }
      toolCards.clear();
    };

    /**
     * Informational notice as a plain assistant text bubble. showMessage
     * defaults to a tool card stuck in 'running' status forever — notices
     * must not use it.
     */
    const notice = (text: string) => {
      appendMsg(this.buildChatMessage(text, 'text'));
    };

    // mdflow button: chat-render wires onFlowAction to send the submitted
    // value as a user message, which starts a follow-up run. The label//id
    // form submits the stable id regardless of the UI language.
    const continueButton = () => {
      const label = i18n.t('agent:agent_loop.continue_label', '▶ Continue this task');
      notice(i18n.t('agent:agent_loop.max_steps_notice', 'Reached the per-task step limit; above is a summary of the progress so far.') + `\n<mdflow>?[${label}//continue]`);
    };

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
          // Close the pre-tool text bubble; the next text delta (usually the
          // final answer) appends a fresh bubble below the tool cards.
          textId = '';
          textBuffer = '';
          const handle = showMessage?.(name, 'tool', undefined, {
            name,
            args,
            summary: summarizeToolArgs(name, args),
          });
          if (handle) {
            toolCards.set(callId, handle as any);
          }
          break;
        }
        case 'ui.card': {
          const { card, title, data } = event.payload ?? {};
          const Comp = getServerCard(String(card));
          if (Comp) {
            appendMsg(this.buildChatMessage(
              <Comp data={data} title={title} />,
              'card',
              'assistant',
              undefined,
              [],
              title || `Card "${card}" was shown.`
            ));
          } else {
            // Unregistered card: degrade to a plain message so the user still
            // sees something and the model's tool result stays consistent.
            appendMsg(this.buildChatMessage(
              `*[card: ${card}]* ${title || ''}\n\`\`\`json\n${JSON.stringify(data, null, 2).slice(0, 1000)}\n\`\`\``,
              'text',
              'assistant'
            ));
          }
          break;
        }
        case 'tool.result': {
          const { callId, content, isError, durationMs } = event.payload;
          const handle = toolCards.get(callId);
          if (handle) {
            if (isError) {
              handle.failed?.(String(content));
            } else {
              handle.setMeta?.({ result: String(content), durationMs, status: 'success' });
            }
          }
          break;
        }
        case 'error':
          finalizeToolCards(`Agent error: ${event.payload?.message ?? 'unknown'}`);
          notice(i18n.t('agent:agent_loop.error', { message: String(event.payload?.message ?? 'unknown'), defaultValue: `Agent error: ${event.payload?.message ?? 'unknown'}` }));
          break;
        case 'loop.done': {
          const { reason, content } = event.payload ?? {};
          if ((reason === 'completed' || reason === 'max-steps') && content) {
            textBuffer = content;
            flushText();
            if (reason === 'max-steps') {
              continueButton();
            }
          } else if (reason !== 'completed') {
            notice(i18n.t('agent:agent_loop.stopped', { reason: String(reason), defaultValue: `Agent stopped: ${reason}` }));
          }
          finalizeToolCards(reason === 'completed' ? '' : `Agent stopped: ${reason}`);
          // Record the final turn into memory so subsequent runs carry context.
          // history ends with THIS turn's user input (pushed at line ~240),
          // so record that verbatim — not history[length-2], which is a stale
          // prior record and corrupted the memory across turns.
          this.push({ role: 'user', content: userContent });
          if (textBuffer.trim() && textBuffer.trim() !== '(tool-only turn)') {
            this.push({ role: 'assistant', content: textBuffer });
          }
          break;
        }
        default:
          break;
      }
    };

    try {
      await runAgentLoop({
        sessionId: this.getServerSessionId(),
        // Same prompt assembly as the frontend loop: OS, project, wiki,
        // memory profile/summary, guides. The per-message context is attached
        // to the user turn (below), not duplicated in the system prompt.
        instruction: await this.buildSystemInstruction({
          fileHint: 'File tools accept absolute paths under the workspace root or the project directory, and relative paths, which resolve against the workspace root (~/.Sally) and fall back to the project directory when not found there. To read or explore project files, use their paths with file_read / file_map (a bare file name resolves to the project directory). To create or edit files, use the file_edit tool; the shell tool runs in the project directory by default — use it for appends, batch operations and CLI commands.',
        }),
        messages: history,
        tools: ['file_read', 'file_map', 'file_edit', 'shell', 'markdown_to_word', 'mcp:*'],
        // Always send a project id: 0 = default project, whose root the
        // server resolves from ~/.Sally/config/default-project.json.
        projectId: this.context.currentProject?.id ?? 0,
        ...(model ? { model } : {}),
        ...(provider ? { provider } : {}),
      }, { onEvent });
    } catch (error: any) {
      // Stream died without a loop.done (network drop, HTTP error): settle
      // the UI anyway so no tool card keeps spinning after the run is gone.
      finalizeToolCards(`Agent stopped: ${error?.message ?? 'connection lost'}`);
      throw error;
    } finally {
      setTyping(false);
      setStatus('done');
    }
  };

  /** Cancel the server-side run for the current chat session. */
  cancelServerAgentLoop = async () => {
    await cancelAgentLoopRun(this.getServerSessionId());
  };
}

export default new Start(dataRangeAnalyzeMixin);
