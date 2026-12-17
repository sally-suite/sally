import { ChatPluginBase, DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import sallyPng from 'chat-list/assets/img/sally.png';
// import CardTools from 'chat-list/components/card-tools';
import React from 'react';
import ContextChat from 'chat-list/components/context-chat';
import { runAgentLoop, cancelAgentLoopRun, attachAgentLoopWithReconnect, getAgentLoopStatus, type AgentEvent } from 'chat-list/service/agent-loop';
import { serializeTree } from 'chat-list/utils/tree';
import { getModel, getProvider } from 'chat-list/local/local';
import type { TokenUsage } from 'chat-list/types/message';
import CardMarkdownToWord from 'chat-list/components/card-markdown-to-word';
import { registerServerCard, getServerCard } from 'chat-list/components/card-registry';
import { ShellApprovalCard } from 'chat-list/components/card-shell-approval';
import { CardError } from 'chat-list/components/card-error';
import { getPermissionMode } from 'chat-list/components/permission-mode-select';
import { canRegisterDeskBrowserTools, DESK_BROWSER_TOOL_NAMES } from 'chat-list/utils/desk-embedded-browser';
import {
  dispatchBrowserAgentClose,
  dispatchBrowserAgentNavigate,
} from 'chat-list/project-sources/plugins/browser/browser-navigate-host';
import { summarizeToolArgs } from 'chat-list/components/tool-message/summary';
import { toolResultToString } from 'chat-list/utils/tool-result';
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

/**
 * Shared server-side agent loop UI (SSE event → chat bubbles).
 * Subclasses supply enterprise vs desktop path hints via getServerLoopFileHint().
 */
export abstract class SallyServerAgentLoop extends ChatPluginBase implements IChatPlugin {
  abstract getServerLoopFileHint(): string;

  /** Extra fields forwarded to POST /api/agent-loop/run (e.g. modelSourceId; resolved server-side). */
  async getAgentLoopRunExtras(): Promise<Record<string, unknown>> {
    return {};
  }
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
  /** Raw user input of the most recent run, for the error card's Retry action. */
  lastUserMessage = '';
  /** True while the server-side agent loop is running for this conversation (one live run per session). */
  serverRunInFlight = false;
  /** True between a user-initiated stop and the next run start; suppresses legacy-loop fallback. */
  serverRunCancelled = false;

  /** Stable session id shared by runs, cancel and trace replay. */
  getServerSessionId = (): string => {
    const conversationId = (this as any).conversationId || this.context.chat?.id;
    return conversationId ? String(conversationId) : 'sally-default';
  };

  renderMessageContext = (context: string, items?: DataContextItem[]) => {
    return (
      <ContextChat content={context} items={items} />
    );
  };
  /**
   * Server-side agent loop entry. Returns true when the message was consumed
   * (including early returns while a run is in flight).
   */
  handleServerAgentOnReceive = async (message: IChatMessage): Promise<boolean> => {
    const { setTyping, appendMsg, setStatus } = this.context;
    setTyping(true);

    if (!message.content) {
      setTyping(false);
      return false;
    }
    this.lastUserMessage = String(message.content);

    if (!useServerAgentLoop()) {
      setTyping(false);
      return false;
    }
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
        setTyping(false);
        return true;
      }

      try {
        this.serverRunInFlight = true;
        this.serverRunCancelled = false;
        // 复位基类停止标志（上一轮 stop 设置的），本次运行视为新运行
        this.stopped = false;
        await this.runServerAgentLoop(message);
        return true;
      } catch (error) {
        // User-initiated stop (UI button or window.abort): the server run was
        // cancelled via /cancel; nothing else to do.
        if ((error as any)?.name === 'AbortError' || this.serverRunCancelled) {
          console.log('[sally-chat] server run aborted by user');
          return true;
        }
        // Debug mode: never fall back to the frontend loop — surface the
        // failure as an error card (with a Retry action) so server-side
        // issues are not masked.
        console.error('[sally-chat] server agent loop failed', error);
        const errMsg = String((error as any)?.message ?? error);
        appendMsg(this.buildChatMessage(
          <CardError
            i18nKey="agent_loop.run_failed"
            message={errMsg}
            retryText={this.lastUserMessage}
          />,
          'card',
          'assistant'
        ));
        return true;
      } finally {
        this.serverRunInFlight = false;
        setTyping(false);
        setStatus?.('done');
      }
  };

  onReceive = async (message: IChatMessage) => {
    console.log('[sally-chat] onReceive', message);
    const handled = await this.handleServerAgentOnReceive(message);
    if (handled) return;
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
    // 任务级中止（与 ChatPluginBase.stop 保持一致）
    this.stopped = true;
    try {
      this.abortController?.abort();
    } catch (e) {
      // ignore
    }
    if (this._typingTimer) {
      clearTimeout(this._typingTimer);
      this._typingTimer = null;
    }
    if (this.context?.setTyping) {
      this.context.setTyping(false);
    }
    this.context?.setAgentActivity?.(null);
    if (this.context?.setStatus) {
      this.context.setStatus('done');
    }
  };

  /**
   * One turn on the server loop: stream AgentEvents and map them onto the
   * chat UI — text deltas stream into one assistant bubble, tool calls render
   * as 'tool' cards that update in place when the result arrives.
   */
  runServerAgentLoop = async (message: IChatMessage, opts: { attach?: boolean; runId?: string } = {}) => {
    const {
      setTyping,
      setStatus,
      setAgentActivity,
      appendMsg,
      updateMsg,
      chat,
      showMessage,
      model: ctxModel,
      provider: ctxProvider,
    } = this.context;
    const attaching = opts.attach === true;
    // 每轮一个 AbortController（基类 startRun 新建并作废上一轮的）：stop 按钮
    // 走 this.abortController.abort()，只有把它的 signal 接到 SSE fetch 上，
    // 停止才真正掐掉这条流——否则只是服务端 /cancel 后本地继续读残帧。
    this.startRun();
    const runSignal = this.abortController?.signal;
    setTyping(true);
    setStatus('typing');
    setAgentActivity?.(i18n.t('chat.agentActivity.connecting'));

    // ── 防串会话守卫：newChat/会话切换后，旧 run 的残存 SSE 事件
    //    不得写入新会话的消息列表和 memory ──
    const convIdAtStart = this.conversationId;
    const isStaleRun = () => this.serverRunCancelled || this.conversationId !== convIdAtStart;
    const guardedAppend = (msg: IChatMessage) => {
      if (isStaleRun()) return;
      appendMsg(msg);
    };
    const guardedUpdate = (id: string, msg: any) => {
      if (isStaleRun()) return;
      updateMsg(id, msg);
    };
    const guardedShowMessage = (...args: Parameters<typeof showMessage>) => {
      if (isStaleRun()) {
        return null;
      }
      return showMessage?.(...args);
    };
    // Re-arm the typing indicator between agent steps. The typing bubble is a
    // one-shot: the next appendMsg (tool card, text bubble) consumes it, so
    // after a tool result there is no feedback while the next model call runs.
    // step.start / tool.result restore it; setTyping(true) is a no-op when
    // already visible, so repeated calls are safe.
    const showTyping = (label = i18n.t('chat.agentActivity.waitingModel')) => {
      if (isStaleRun()) return;
      setAgentActivity?.(label);
      setTyping(true);
      setStatus?.('typing');
    };

    // Idle watchdog for silent streaming windows. Some providers buffer tool
    // calls and emit NOTHING between the last text delta and stream end (the
    // tool.call event only fires then), so no specific event can be hooked.
    // Every event resets a 1s timer; 1s of silence with no running tool card
    // (its spinner is already the feedback) re-arms the typing indicator.
    // loop.done / error / stream end clear it permanently.
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let runningToolCalls = 0;
    const clearIdleWatchdog = () => {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
    };
    const resetIdleWatchdog = () => {
      if (isStaleRun()) return;
      clearIdleWatchdog();
      idleTimer = setTimeout(() => {
        idleTimer = null;
        if (runningToolCalls === 0) {
          showTyping();
        }
      }, 1000);
    };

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
    const userContent = attaching
      ? ''
      : (message.context
        ? `${String(message.content)}\n\n(For reference:\n<context>\n${message.context}\n</context>)`
        : String(message.content));
    if (!attaching) {
      history.push({ role: 'user', content: userContent });
    }

    // Streaming assistant bubble: append once, then update in place.
    // A tool call "closes" the current bubble (textId reset) so the final
    // reply after the tools appends as a NEW bubble below the tool cards —
    // reusing the pre-tool bubble would update it in place, visually
    // inserting the final answer above the tool messages.
    let textId: string | undefined = '';
    let textBuffer = '';
    // Server-assigned id of the bubble being streamed. The loop is the single
    // source of truth for message ids, so the local bubble adopts it: the
    // client's incremental sync then upserts the SAME row the server wrote.
    let textMsgId: string | undefined;
    // Token usage of the current turn, accumulated from the run's `usage`
    // events (one per model call) and attached to the final assistant bubble
    // at loop.done — same per-turn bucketing as DeepSeek Harness token-meter.
    let turnUsage: TokenUsage | undefined;
    const flushText = () => {
      // Nothing to show yet: skip instead of appending a '...' placeholder
      // bubble (e.g. empty message.complete chunks around tool calls).
      if (!textBuffer.trim()) {
        return;
      }
      const content = textBuffer;
      if (!textId) {
        const msg = this.buildChatMessage(content, 'text');
        // Adopt the server's message id so both writers target one row.
        if (textMsgId) msg._id = textMsgId;
        guardedAppend(msg);
        textId = msg._id;
      } else {
        guardedUpdate(textId, { ...this.buildChatMessage(content, 'text'), _id: textId } as any);
      }
    };

    // Tool cards: one bubble per call, updated to its result. The handle now
    // carries structured ToolMessageMeta (name/args/result) for the
    // collapsible ToolMessage row.
    const toolCards = new Map<string, { setMeta: (m: any) => void; succeeded: (r?: string, ms?: number) => void; failed: (e: string) => void }>();
    // Compact per-turn tool log, recorded into memory with the final answer
    // so the model sees what tools did in previous turns.
    const toolLog: string[] = [];
    const logIndex = new Map<string, number>();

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
    const notice = (text: string, msgId?: string) => {
      // msgId: the server-allocated id of this notice (loop.done payload) so
      // the client bubble and the persisted row converge on one _id.
      guardedAppend({
        ...this.buildChatMessage(text, 'text'),
        ...(msgId ? { _id: msgId } : {}),
      } as any);
    };

    // mdflow button: chat-render wires onFlowAction to send the submitted
    // value as a user message, which starts a follow-up run. The label//id
    // form submits the stable id regardless of the UI language.
    const continueButton = (msgId?: string) => {
      const label = i18n.t('agent:agent_loop.continue_label', '▶ Continue this task');
      notice(i18n.t('agent:agent_loop.max_steps_notice', 'Reached the per-task step limit; above is a summary of the progress so far.') + `\n<mdflow>?[${label}//continue]`, msgId);
    };

    const onEvent = (event: AgentEvent) => {
      // Any arriving event proves the stream is alive — restart the idle
      // watchdog so typing only shows after real silence.
      resetIdleWatchdog();
      switch (event.type) {
        case 'step.start':
          showTyping(i18n.t('chat.agentActivity.waitingModel'));
          break;
        case 'reasoning.delta':
          setAgentActivity?.(i18n.t('chat.agentActivity.thinking'));
          break;
        case 'message.delta':
          // Text is actively streaming again — drop any idle-typing dots that
          // a mid-stream pause may have shown (flushText's append would only
          // consume them when the bubble is new, not when updating in place).
          setTyping(false);
          setAgentActivity?.(i18n.t('chat.agentActivity.replying'));
          setStatus?.('processing');
          if (event.payload?.msgId) textMsgId = event.payload.msgId;
          textBuffer += event.payload?.delta ?? '';
          flushText();
          break;
        case 'message.complete':
          if (event.payload?.msgId) textMsgId = event.payload.msgId;
          textBuffer = event.payload?.content ?? textBuffer;
          flushText();
          // If the step continues with tool calls, the idle watchdog re-arms
          // the typing indicator after 1s of silence; loop.done / tool.call
          // cancel it before that, so short turns never flash the dots.
          break;
        case 'tool.call': {
          const { callId, name, arguments: args, msgId } = event.payload;
          if (name === 'browser_close') {
            dispatchBrowserAgentClose();
          } else if (name === 'browser_navigate') {
            const url = typeof args === 'object' && args && 'url' in args
              ? String((args as { url?: string }).url ?? '')
              : undefined;
            dispatchBrowserAgentNavigate(url || undefined);
          }
          runningToolCalls += 1;
          setAgentActivity?.(null);
          // Close the pre-tool text bubble; the next text delta (usually the
          // final answer) appends a fresh bubble below the tool cards.
          textId = '';
          textBuffer = '';
          textMsgId = undefined;
          const handle = guardedShowMessage(name, 'tool', undefined, {
            name,
            args,
            summary: summarizeToolArgs(name, args),
          }, msgId);
          if (handle) {
            toolCards.set(callId, handle as any);
          }
          toolLog.push(`${name}(${String(args ?? '').slice(0, 200)})`);
          logIndex.set(callId, toolLog.length - 1);
          break;
        }
        case 'ui.card': {
          const { card, title, data, msgId } = event.payload ?? {};
          const Comp = getServerCard(String(card));
          if (Comp) {
            const msg = this.buildChatMessage(
              <Comp data={data} title={title} />,
              'card',
              'assistant',
              undefined,
              [],
              title || `Card "${card}" was shown.`
            );
            if (msgId) msg._id = msgId;
            guardedAppend(msg);
          } else {
            // Unregistered card: degrade to a plain message so the user still
            // sees something and the model's tool result stays consistent.
            const msg = this.buildChatMessage(
              `*[card: ${card}]* ${title || ''}\n\`\`\`json\n${JSON.stringify(data, null, 2).slice(0, 1000)}\n\`\`\``,
              'text',
              'assistant'
            );
            if (msgId) msg._id = msgId;
            guardedAppend(msg);
          }
          break;
        }
        case 'approval.request': {
          // Shell permission gate: render an interactive approval card whose
          // buttons POST the decision back via /respond (kind='approval').
          // The run pauses server-side until the decision arrives (or the
          // 120s server timeout auto-rejects).
          const p = event.payload ?? {};
          guardedAppend(this.buildChatMessage(
            <ShellApprovalCard
              sessionId={event.sessionId}
              runId={event.runId}
              callId={String(p.callId ?? '')}
              toolName={String(p.tool ?? 'shell')}
              command={String(p.command ?? '')}
              cwd={String(p.cwd ?? '')}
              reason={String(p.reason ?? '')}
              risk={String(p.risk ?? '')}
              prefixes={Array.isArray(p.prefixes) ? p.prefixes.map((x) => String(x)) : []}
            />,
            'card',
            'assistant'
          ));
          break;
        }
        case 'tool.result': {
          const { callId, content, isError, durationMs, name } = event.payload;
          if (!isError && name === 'browser_navigate') {
            window.dispatchEvent(new CustomEvent('sally:browser-history-changed'));
          }
          runningToolCalls = Math.max(0, runningToolCalls - 1);
          const handle = toolCards.get(callId);
          if (handle) {
            if (isError) {
              handle.failed?.(String(content));
            } else {
              handle.setMeta?.({ result: toolResultToString(content), durationMs, status: 'success' });
            }
          }
          const idx = logIndex.get(callId);
          if (idx !== undefined) {
            toolLog[idx] += ` → ${isError ? 'ERROR' : 'ok'}: ${String(content ?? '').replace(/\s+/g, ' ').slice(0, 300)}`;
          }
          // Tool finished — while waiting for the model's next output, show
          // typing again (also covers frontend tools answered via /respond).
          showTyping();
          break;
        }
        case 'error':
          clearIdleWatchdog();
          finalizeToolCards(`Agent error: ${event.payload?.message ?? 'unknown'}`);
          // Error card with the {{message}} variable interpolated and a Retry
          // button that re-sends the failed user input.
          guardedAppend(this.buildChatMessage(
            <CardError
              message={String(event.payload?.message ?? 'unknown')}
              retryText={this.lastUserMessage}
            />,
            'card',
            'assistant'
          ));
          break;
        case 'usage': {
          // Accumulate per-call usage into the turn's buckets (Harness-style
          // additive fold). cacheReadTokens only tracked when reported.
          const p = Number(event.payload?.promptTokens ?? 0);
          const c = Number(event.payload?.completionTokens ?? 0);
          const total = Number(event.payload?.totalTokens ?? p + c);
          const cached = event.payload?.cacheReadTokens;
          if (!turnUsage) turnUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0, calls: 0 };
          turnUsage.promptTokens += p;
          turnUsage.completionTokens += c;
          turnUsage.totalTokens += total;
          turnUsage.calls += 1;
          if (cached !== undefined) {
            turnUsage.cacheReadTokens = (turnUsage.cacheReadTokens ?? 0) + Number(cached);
          }
          break;
        }
        case 'loop.done': {
          const { reason, content, msgId, noticeMsgId } = event.payload ?? {};
          // Run is over: never show the idle-typing dots after the answer.
          clearIdleWatchdog();
          if ((reason === 'completed' || reason === 'max-steps') && content) {
            // The final bubble's server id: adopt it, and open a NEW bubble
            // when the currently tracked one belongs to an earlier segment
            // (a tool call closed it) — otherwise the id and the row diverge.
            if (msgId) {
              textMsgId = msgId;
              if (textId && textId !== msgId) textId = '';
            }
            textBuffer = content;
            flushText();
            if (reason === 'max-steps') {
              continueButton(noticeMsgId);
            }
          } else if (reason !== 'completed') {
            notice(i18n.t('agent:agent_loop.stopped', { reason: String(reason), defaultValue: `Agent stopped: ${reason}` }), noticeMsgId);
          }
          finalizeToolCards(reason === 'completed' ? '' : `Agent stopped: ${reason}`);
          // Attach the turn's token usage to the final assistant bubble so it
          // renders next to the bubble actions and persists with the session.
          if (turnUsage && textId && !isStaleRun()) {
            guardedUpdate(textId, {
              ...this.buildChatMessage(textBuffer, 'text'),
              _id: textId,
              usage: turnUsage,
            } as any);
          }
          // Record the final turn into memory so subsequent runs carry context.
          // history ends with THIS turn's user input (pushed at line ~240),
          // so record that verbatim — not history[length-2], which is a stale
          // prior record and corrupted the memory across turns.
          // 防串会话：newChat 后旧 run 的 loop.done 不得写入新会话的 memory。
          if (!isStaleRun() && !attaching) {
            this.push({ role: 'user', content: userContent });
            if (textBuffer.trim() && textBuffer.trim() !== '(tool-only turn)') {
              // Attach this turn's tool log so the model sees what tools did
              // in previous turns (traces are not sent back across runs).
              const memoryContent = toolLog.length > 0
                ? `${textBuffer}\n\n[Tool calls this turn]\n${toolLog.join('\n')}`
                : textBuffer;
              this.push({ role: 'assistant', content: memoryContent });
            }
          }
          break;
        }
        default:
          break;
      }
    };

    try {
      if (attaching) {
        // Re-attach: the server replays every buffered event of the live run,
        // so the same onEvent handler rebuilds the bubbles with the same ids.
        // Mark the session even though we didn't start the run: after a page
        // reload the in-memory guard set is empty, and the server is still the
        // single writer for this conversation — the client must not full-sync.
        this.context.markServerAgentRun?.(this.getServerSessionId());
        // 断线自动续流（二期 A#3）：手机切后台 / 锁屏 / 蜂窝与 Wi-Fi 切换都会掐掉
        // SSE，而服务端 run 仍在继续并写库。原实现掉线即抛错，UI 永久停在半截答案
        // 上。这里按 seq 游标退避重连，只补掉线期间漏掉的事件。
        let reconnectMsgId = '';
        let reconnectRestored = false;
        const setReconnectNotice = (key: string, fallback: string) => {
          const built = this.buildChatMessage(i18n.t(`agent:agent_loop.${key}`, fallback), 'text') as any;
          if (!reconnectMsgId) {
            reconnectMsgId = built._id;
            guardedAppend(built);
          } else {
            guardedUpdate(reconnectMsgId, { ...built, _id: reconnectMsgId });
          }
        };
        const onAttachEvent = (event: AgentEvent) => {
          if (reconnectMsgId && !reconnectRestored) {
            reconnectRestored = true;
            setReconnectNotice('reconnected', 'Connection restored, resuming…');
          }
          onEvent(event);
        };
        const { gaveUp } = await attachAgentLoopWithReconnect(this.getServerSessionId(), {
          onEvent: onAttachEvent,
          ...(opts.runId ? { runId: opts.runId } : {}),
          ...(runSignal ? { signal: runSignal } : {}),
          onRetry: () => {
            reconnectRestored = false;
            setReconnectNotice('reconnecting', 'Connection lost, reconnecting…');
          },
        });
        // 重连上限用尽：run 大概率还在电脑上跑，服务端是这条会话的写入者，
        // 历史里会有完整结果——提示用户稍后刷新，而不是把半截答案当成终态。
        if (gaveUp && !isStaleRun()) {
          setReconnectNotice('reconnect_failed', 'Reconnect failed. The agent is still running on your computer — refresh this conversation later to see the full result.');
        }
      } else {
        // From this point the server is the single writer of this
        // conversation's history: the store's saveChatHistory skips sessions
        // marked here so its full sync cannot clobber background-written rows.
        this.context.markServerAgentRun?.(this.getServerSessionId());
        await runAgentLoop({
          sessionId: this.getServerSessionId(),
          // Same prompt assembly as the frontend loop: OS, project, wiki,
          // memory profile/summary, guides. The per-message context is attached
          // to the user turn (below), not duplicated in the system prompt.
          instruction: await this.buildSystemInstruction({
            fileHint: this.getServerLoopFileHint(),
            // The shell/file tools run on the SERVER, so the browser's OS is
            // wrong here. Skip the client-side System Info section; the server
            // (agent-loop/loop.ts buildSystemPrompt) injects its own section
            // based on process.platform.
            includeSystemInfo: false,
            // The server also injects a per-user memory summary — skip the
            // client-side one to avoid the same section appearing twice.
            includeMemorySummary: false,
          }),
          messages: history,
          // The user turn travels with the run so the SERVER persists it even
          // when this client detaches mid-run. Text-only: card messages carry
          // React nodes that cannot cross the wire.
          ...(message.type === 'text' ? {
            userMessage: {
              _id: message._id,
              type: message.type,
              content: message.content,
              text: message.text,
              role: 'user',
              position: 'right',
              from: message.from,
              mentions: message.mentions,
              createdAt: (message as any).createdAt,
            },
          } : {}),
          // Installable tool pool: the server always loads DEFAULT_TOOLS
          // (file_read / file_edit / shell), always exposes 'siege', and loads
          // the rest on demand via `siege "tool install <name>"` (per-session
          // LRU-capped state). Pool order is irrelevant.
          tools: [
            'file_read',
            'file_map',
            'file_edit',
            'shell',
            'markdown_to_word',
            'pdf_to_image',
            'analyze_image',
            'create_images',
            'mcp:*',
            ...(canRegisterDeskBrowserTools() ? DESK_BROWSER_TOOL_NAMES : []),
          ],
          // Always send a project id: 0 = default project, whose root the
          // server resolves from ~/.Sally/config/default-project.json.
          projectId: this.context.currentProject?.id ?? 0,
          // Permission preset chosen in the composer dropdown; read at run
          // start so a mid-run switch does not affect the running loop.
          permissionMode: getPermissionMode(),
          ...(model ? { model } : {}),
          ...(provider ? { provider } : {}),
          ...(await this.getAgentLoopRunExtras()),
          // Tree snapshot so the SERVER can append this run's messages to the
          // conversation tree — fork branches survive a run whose client
          // detached (design doc §4.2 树快照).
          ...(this.context.chatTree ? {
            treeSnapshot: serializeTree(this.context.chatTree),
            treeTurnId: this.context.chatTree.currentTurnId ?? null,
          } : {}),
        }, { onEvent, ...(runSignal ? { signal: runSignal } : {}) });
        }
    } catch (error: any) {
      // Stream died without a loop.done (network drop, HTTP error): settle
      // the UI anyway so no tool card keeps spinning after the run is gone.
      finalizeToolCards(`Agent stopped: ${error?.message ?? 'connection lost'}`);
      // Flush whatever usage the calls before the failure reported so the
      // session totals don't silently drop the aborted turn's consumption.
      if (turnUsage && textId && !isStaleRun()) {
        guardedUpdate(textId, {
          ...this.buildChatMessage(textBuffer, 'text'),
          _id: textId,
          usage: turnUsage,
        } as any);
      }
      throw error;
    } finally {
      clearIdleWatchdog();
      setAgentActivity?.(null);
      setTyping(false);
      setStatus('done');
    }
  };

  /** Cancel the server-side run for the current chat session. */
  cancelServerAgentLoop = async () => {
    await cancelAgentLoopRun(this.getServerSessionId());
  };

  /**
   * Re-attach to a run that is still alive on the server (page reload, coming
   * back to a conversation, another tab). The server is the single writer, so
   * the client only needs to rebuild its view from the replayed event stream.
   *
   * Returns true when a live run was found (and the caller should treat the
   * conversation as running); false when there is nothing to resume.
   */
  resumeServerRun = async (): Promise<boolean> => {
    const { setTyping, setStatus } = this.context;
    if (this.serverRunInFlight) return false;
    const status = await getAgentLoopStatus(this.getServerSessionId());
    if (!status.running) return false;
    this.serverRunInFlight = true;
    this.serverRunCancelled = false;
    this.stopped = false;
    try {
      // runId 用于校验续流游标：seq 是 per-run 计数，轮次不同必须全量回放
      await this.runServerAgentLoop(null as any, { attach: true, ...(status.runId ? { runId: status.runId } : {}) });
      return true;
    } catch (error) {
      console.warn('[sally-chat] re-attach failed', error);
      return false;
    } finally {
      this.serverRunInFlight = false;
      setTyping(false);
      setStatus?.('done');
    }
  };
}

