import { ChatPluginBase, DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import sallyPng from 'chat-list/assets/img/sally.png';
// import CardTools from 'chat-list/components/card-tools';
import React from 'react';
import ContextChat from 'chat-list/components/context-chat';
import { runAgentLoop, cancelAgentLoopRun, attachAgentLoopWithReconnect, getAgentLoopStatus, reconcileAgentRunState, waitForOnline, resetAgentLoopSeq, type AgentEvent } from 'chat-list/service/agent-loop';
import { updateAgentRunState, getAgentRunState, isSessionRunning } from 'chat-list/store/agent-run-state';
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
import { chatActions } from 'chat-list/store/chat-adapter';

/**
 * ⚠️ 对称双写警告：本文件（desk/enter/mobile 构建入口，经 index.desk.tsx /
 * index.enter.tsx 继承 SallyServerAgentLoop）与 plugins/sally-chat/index.tsx
 * （CDN/Web 构建，class Start 独立实现）各持一份 server agent loop 的运行
 * 逻辑（runServerAgentLoop / resumeAfterStreamEnd / stop / 状态双写等）。
 * 修改任一侧的运行时行为时，必须对称修改另一侧，否则两条构建链路行为
 * 漂移（如 desk 侧的 browser_close 处理在 CDN 侧不存在）。彻底收敛需抽
 * 共享模块，作为独立重构任务处理。
 */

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

/**
 * Memory compaction threshold for the server loop: above this many entries
 * the older turns are summarized via summaryHistory (same mechanism the
 * frontend loop uses in plugin.tsx onReceive) so early context is preserved
 * as a digest instead of being silently dropped by the recent-window slice.
 */
const AGENT_LOOP_MEMORY_COMPACT_THRESHOLD = 40;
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
    // const { appendMsg, setPlugins, plugins } = chatActions;
    // appendMsg(this.buildChatMessage(mark, 'text'))
  };
  tools: any[] = ['run_cli', 'wiki', 'markdown_to_word', 'create_slide', 'file_read', 'file_write', 'file_insert', 'file_replace', 'file_delete', 'file_mkdir', 'file_grep', 'file_map', 'analyze_image', 'pdf_to_image'];
  agents: any[] = ['vision'];
  initialize = false;
  /** Raw user input of the most recent run, for the error card's Retry action. */
  lastUserMessage = '';
  /**
   * 每会话独立的 SSE 中止控制器：并行 run（多会话同时跑）时 stop 只掐掉
   * 当前会话的流，不误伤其他会话的后台连接。运行中/取消等状态统一存
   * store/agent-run-state（按 sessionId），不再用实例级布尔字段。
   */
  abortControllerBySession = new Map<string, AbortController>();

  /** Stable session id shared by runs, cancel and trace replay. */
  getServerSessionId = (): string => {
    const conversationId = (this as any).conversationId || chatActions.chat?.id;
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
    const { setTyping, appendMsg } = chatActions;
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
    // 发送瞬间定格会话 id：后续 conversationId 可能被会话切换改写，Map 写入
    // 必须始终落在本 run 自己的会话上。
    const sessionId = this.getServerSessionId();

    // One live run per session: reject concurrent sends, allow "stop" to cancel.
    // 并行 run：只在「本会话」已有 live run 时拦截；其他会话在跑不影响这里。
    if (isSessionRunning(sessionId)) {
      if (text === 'stop' || text === '停止') {
        updateAgentRunState(sessionId, { cancelled: true });
        await this.cancelServerAgentLoop();
        appendMsg(this.buildChatMessage(i18n.t('agent:agent_loop.cancelled', 'Agent run cancelled.'), 'text'));
      } else {
        appendMsg(this.buildChatMessage(i18n.t('agent:agent_loop.still_running', 'Agent is still running in this conversation. Wait for it to finish, or send "stop" to cancel.'), 'text'));
      }
      setTyping(false);
      return true;
    }

    try {
      // 复位基类停止标志（上一轮 stop 设置的），本次运行视为新运行
      this.stopped = false;
      await this.runServerAgentLoop(message);
      return true;
    } catch (error) {
      // User-initiated stop (UI button or window.abort): the server run was
      // cancelled via /cancel; nothing else to do.
      if ((error as any)?.name === 'AbortError' || getAgentRunState(sessionId)?.cancelled) {
        console.log('[sally-chat] server run aborted by user');
        return true;
      }
      // 429 并发上限（服务端可配置的每用户并行 run 数）：这是限流提示而非
      // run 失败——run 没有启动，不必走错误卡/重连兜底。
      if ((error as any)?.code === 429) {
        console.warn('[sally-chat] server run rejected: concurrency limit');
        appendMsg(this.buildChatMessage(i18n.t('agent:agent_loop.concurrency_limit', 'Concurrent run limit reached. Wait for a running task to finish.'), 'text'));
        return true;
      }
      // Debug mode: never fall back to the frontend loop — surface the
      // failure as an error card (with a Retry action) so server-side
      // issues are not masked.
      console.error('[sally-chat] server agent loop failed', error);
      const errMsg = String((error as any)?.message ?? error);
      // 会话守卫：后台 run 失败时用户可能已切到其他会话，错误卡只能落到
      // 本 run 自己的会话；切走后服务端的 error 事件已持久化，重新进入
      // 会话可见，不往当前会话的消息列表里塞别人的错误。
      if (this.getServerSessionId() === sessionId) {
        appendMsg(this.buildChatMessage(
          <CardError
            i18nKey="agent_loop.run_failed"
            message={errMsg}
            retryText={this.lastUserMessage}
          />,
          'card',
          'assistant'
        ));
      }
      // 用服务端实况校正监控状态：覆盖 run 未及进入 runServerAgentLoop 的
      // try 就抛错（如取模型配置失败）等 Map 残留 running 的极端路径。
      void reconcileAgentRunState(sessionId);
      return true;
    } finally {
      // 主流程的状态收尾由 runServerAgentLoop 的 finally 按会话归属处理
      // （Map 永远写本会话，全局 UI 只在当前会话时更新）；这里只兜底
      // 复位输入框 typing。
      setTyping(false);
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
    const sessionId = this.getServerSessionId();
    const hasServerRun = isSessionRunning(sessionId);
    if (hasServerRun) {
      updateAgentRunState(sessionId, { cancelled: true });
      // Fire-and-forget: POST /agent-loop/cancel aborts the loop's AbortController.
      this.cancelServerAgentLoop().catch((error) => {
        console.warn('[sally-chat] server run cancel failed', error);
      });
    }
    // 任务级中止（与 ChatPluginBase.stop 保持一致）
    this.stopped = true;
    if (hasServerRun) {
      // server run：中止只精确作用于本会话的控制器（runSignal 已由
      // request 层桥接到 SSE fetch）。legacy 全局中止（window.abort /
      // this.abort / this.abortController）在并行 run 下指向「最近一次
      // 创建」的控制器——可能是其他会话的后台流，会误杀，必须跳过。
      try {
        this.abortControllerBySession.get(sessionId)?.abort();
      } catch (e) {
        // ignore
      }
    } else {
      // ── base stop body（ChatPluginBase.stop 内联；legacy 前端循环场景）──
      if (window.abort) {
        window.abort();
      }
      if (this.abort) {
        this.abort();
      }
    }
    if (this._typingTimer) {
      clearTimeout(this._typingTimer);
      this._typingTimer = null;
    }
    if (chatActions?.setTyping) {
      chatActions.setTyping(false);
    }
    chatActions?.setAgentActivity?.(null);
    if (chatActions?.setStatus) {
      chatActions.setStatus('done');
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
    } = chatActions;
    const attaching = opts.attach === true;
    // ── 防串会话守卫：newChat/会话切换后，旧 run 的残存 SSE 事件
    //    不得写入新会话的消息列表和 memory ──
    const convIdAtStart = this.conversationId;
    // 每会话一个 AbortController：不再走基类 startRun（它会作废上一轮控制
    // 器，并行 run 时那可能是其他会话的后台流）。runSignal 已接入 SSE fetch
    // （service/agent-loop → utils/request），stop/切换都能真正掐掉本会话的流。
    this.abortControllerBySession.get(convIdAtStart)?.abort();
    const controller = new AbortController();
    this.abortControllerBySession.set(convIdAtStart, controller);
    // 基类字段同步指向最新控制器，遗留路径（消息发送等读 abortSignal）不受影响
    this.abortController = controller;
    this.runToken += 1;
    this.stopped = false;
    const runSignal = controller.signal;

    // 运行状态双写：per-session Map 永远写（后台会话也保持实时，供会话列表
    // 监控），全局 UI 仅当本 run 的会话仍是当前会话时才更新——并行 run 时
    // 互不干扰。
    const syncRunState = (patch: { running?: boolean; status?: 'typing' | 'processing' | 'done'; activity?: string | null; typing?: boolean; cancelled?: boolean }) => {
      updateAgentRunState(convIdAtStart, patch);
      if (isStaleRun()) return;
      if (patch.status !== undefined) setStatus?.(patch.status);
      if (patch.activity !== undefined) setAgentActivity?.(patch.activity);
      if (patch.typing !== undefined) setTyping(patch.typing);
    };

    const isStaleRun = () => getAgentRunState(convIdAtStart)?.cancelled === true || this.conversationId !== convIdAtStart;

    syncRunState({ running: true, attached: true, cancelled: false, status: 'typing', activity: i18n.t('chat.agentActivity.connecting'), typing: true });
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
      syncRunState({ status: 'typing', activity: label, typing: true });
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

    // Long-session memory compaction (symmetric with plugins/sally-chat/index.tsx):
    // mirror the frontend loop's summaryHistory behavior so turns beyond the
    // recent window become a summary rather than being dropped silently.
    // Best-effort — on failure keep raw memory and continue with the window.
    if (!attaching && (this.memory?.length ?? 0) > AGENT_LOOP_MEMORY_COMPACT_THRESHOLD) {
      try {
        this.memory = await this.summaryHistory(this.memory, AGENT_LOOP_MEMORY_COMPACT_THRESHOLD);
      } catch (error) {
        console.warn('[sally-chat] memory compaction failed', error);
      }
    }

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

    // 终态标记 + 本 run 的 runId：run 模式断线兜底靠它们判断流结束是否伴随
    // loop.done/error（未收到终态事件时探测 /status 转续传），以及本 run
    // 是否已被其他端的更新 run 取代（与 status.runId 比对）。
    let sawTerminal = false;
    let liveRunId = '';

    // 审批卡构建 + 请求 payload 缓存：approval.decision 到达时（含重入全量
    // 回放：request 与 decision 先后重放）用缓存 payload 把卡片原地更新为
    // 已结算终态，避免恢复视图里出现一张可点击但 /respond 已结算的死卡。
    const approvalRequests = new Map<string, any>();
    const buildApprovalCardMsg = (event: AgentEvent, p: any, decision?: 'allowed' | 'rejected', respondSessionId?: string) => {
      const msg = this.buildChatMessage(
        <ShellApprovalCard
          // Sub-agent delegation: bridged approval cards must answer against the
          // CHILD session (pending key lives on the child's run), not the
          // parent stream the event arrived on.
          sessionId={respondSessionId ?? event.sessionId}
          runId={event.runId}
          callId={String(p.callId ?? '')}
          toolName={String(p.tool ?? 'shell')}
          command={String(p.command ?? '')}
          cwd={String(p.cwd ?? '')}
          reason={String(p.reason ?? '')}
          risk={String(p.risk ?? '')}
          prefixes={Array.isArray(p.prefixes) ? p.prefixes.map((x) => String(x)) : []}
          browserAction={typeof p.browserAction === 'string' ? p.browserAction : undefined}
          browserUrl={typeof p.browserUrl === 'string' ? p.browserUrl : undefined}
          browserSensitive={p.browserSensitive === true}
          decision={decision}
        />,
        'card',
        'assistant'
      );
      // 稳定 _id：重入会话的全量回放会重发本事件，靠 appendMsg 按 id 幂等
      // 去重；服务端持久化（session-persist）也用同一 id 方案。
      msg._id = `approval-${String(p.callId ?? '')}`;
      return msg;
    };

    // ── Sub-agent delegation: child-event folding (design §6.1) ──────────────
    // Child events arrive on the parent SSE carrying childSessionId; they
    // render as progress on the delegate tool card (not as separate bubbles).
    let activeForkCallId: string | undefined;
    const childStates = new Map<string, { runId: string; finished: boolean; failed: boolean }>();
    const updateForkCardProgress = () => {
      if (!activeForkCallId) return;
      const handle = toolCards.get(activeForkCallId);
      if (!handle?.setMeta) return;
      const states = [...childStates.values()];
      if (!states.length) return;
      const done = states.filter((s) => s.finished).length;
      const failed = states.filter((s) => s.failed).length;
      handle.setMeta({
        summary: `delegate: ${done}/${states.length} sub-agent${states.length > 1 ? 's' : ''} finished${failed ? ` (${failed} failed)` : ''}`,
      });
    };
    const onChildEvent = (event: AgentEvent) => {
      const childId = String(event.childSessionId);
      const p: any = event.payload ?? {};
      if (!childStates.has(childId)) {
        childStates.set(childId, { runId: event.runId, finished: false, failed: false });
      }
      switch (event.type) {
        case 'tool.call':
        case 'tool.result':
          // Child tool activity only refreshes the delegate card's spinner —
          // the child conversation keeps its own full tool cards.
          updateForkCardProgress();
          break;
        case 'approval.request':
          // Child approval cards route the /respond answer to the CHILD
          // session (sessionId + runId are the child's in the bridged event).
          approvalRequests.set(String(p.callId ?? ''), p);
          guardedAppend(buildApprovalCardMsg(event, p, undefined, childId));
          break;
        case 'approval.decision': {
          const callId = String(p.callId ?? '');
          const req = approvalRequests.get(callId);
          if (req) {
            const decision = p.decision === 'reject' ? 'rejected' as const : 'allowed' as const;
            guardedUpdate(`approval-${callId}`, buildApprovalCardMsg(event, req, decision, childId) as any);
          }
          break;
        }
        case 'error':
          // Fatal child failure: reflect it on the delegate card itself (not just
          // the notice bubble) — the card otherwise keeps spinning until every
          // child settles, which reads as "stuck".
          childStates.get(childId)!.failed = true;
          updateForkCardProgress();
          notice(`Sub-agent error: ${String(p.message ?? 'unknown')}`);
          break;
        case 'loop.done': {
          const state = childStates.get(childId);
          if (state) state.finished = true;
          updateForkCardProgress();
          break;
        }
        default:
          break;
      }
    };

    const onEvent = (event: AgentEvent) => {
      // Any arriving event proves the stream is alive — restart the idle
      // watchdog so typing only shows after real silence.
      resetIdleWatchdog();
      if (event.type === 'run' && event.payload?.runId) liveRunId = String(event.payload.runId);
      // Sub-agent delegation: bridged child events (childSessionId set) are folded
      // into the delegate tool card instead of the main message flow — the child
      // conversation is a separate session the user can open from the tree.
      // Their terminal events are the child's, NOT this run's.
      if (event.childSessionId) {
        onChildEvent(event);
        return;
      }
      if (event.type === 'loop.done' || event.type === 'error') sawTerminal = true;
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
          syncRunState({ status: 'processing', activity: i18n.t('chat.agentActivity.replying'), typing: false });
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
          // Sub-agent delegation: remember the active delegate card so bridged child
          // events fold their progress into it.
          if (name === 'delegate') {
            activeForkCallId = String(callId);
            childStates.clear();
          }
          runningToolCalls += 1;
          syncRunState({ activity: null });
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
          approvalRequests.set(String(p.callId ?? ''), p);
          guardedAppend(buildApprovalCardMsg(event, p));
          break;
        }
        case 'approval.decision': {
          // 决策已结算（用户点击、120s 超时或 abort 都会发本事件）：把卡片
          // 原地更新为终态。payload 缓存缺失（本流没见过对应 request，如
          // 增量续传恰好从 decision 开始）时跳过——服务端持久化的终态会在
          // 下次恢复会话时生效。
          const p = event.payload ?? {};
          const callId = String(p.callId ?? '');
          const req = approvalRequests.get(callId);
          if (req) {
            const decision = p.decision === 'reject' ? 'rejected' as const : 'allowed' as const;
            guardedUpdate(`approval-${callId}`, buildApprovalCardMsg(event, req, decision) as any);
          }
          break;
        }
        case 'tool.result': {
          const { callId, content, isError, durationMs, name } = event.payload;
          if (!isError && name === 'browser_navigate') {
            window.dispatchEvent(new CustomEvent('sally:browser-history-changed'));
          }
          // PDF annotation tools write sidecar files: notify open previews to refresh
          // right away. Can't rely on file_watch alone — the agent's first write creates
          // the comments/<dir>/ directory, and fs.watch often misses events under a
          // newly created directory.
          if (!isError && (name === 'pdf_add_comments' || name === 'pdf_remove_comment')) {
            window.dispatchEvent(new CustomEvent('pdf_comments_changed'));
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
          // Settled → drop the handle so the run-end finalizeToolCards sweep
          // only closes cards that never received a result; sweeping settled
          // ones would flip them back to failed('') — every finished card
          // rendered red with an empty error section.
          toolCards.delete(callId);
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

    // 断线重连提示气泡：attach 恢复与 run 模式断线兜底共用，同一气泡原地
    // 更新，避免每次重连都新增一条。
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

    /**
     * run 模式断线兜底：主连接流结束（干净 resolve 或抛错）但没收到
     * loop.done 时调用。连接被掐（切后台 / 锁屏 / 代理空闲超时）≠ run 结束
     * ——探测 /status，服务端仍在跑就按 seq 游标转 attach 续传：
     * - 用户还在本会话：带重连提示气泡续传到 loop.done/error，用户无感；
     * - 用户已切走（isStaleRun）：后台静默续连——UI 写入被 isStaleRun 拦掉，
     *   事件照常推进 seq 游标与 per-session Map，用户切回时无缝衔接；
     *   否则「Map 标记 running 但流已死」会让重入会话没有任何恢复路径。
     * 返回 true 表示兜底已接管终态（续传到 loop.done/error，或后台续连已
     * 结束并按服务端实况校正），调用方不再按连接错误结算。
     */
    const resumeAfterStreamEnd = async (): Promise<boolean> => {
      if (sawTerminal || runSignal?.aborted) {
        if (isStaleRun()) void reconcileAgentRunState(convIdAtStart);
        return false;
      }
      // 离线时 getAgentLoopStatus 会把 fetch 失败吞成 running:false，与「run
      // 已结束」不可区分——先等网络恢复再探测，否则移动端锁屏（SSE 断开与
      // 网络挂起同时发生）会被误结算成 Agent stopped，而用户留在原会话内
      // 没有自动恢复入口。
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await waitForOnline(30_000, runSignal);
        if (isStaleRun() || runSignal?.aborted) return false;
      }
      const status = await getAgentLoopStatus(this.getServerSessionId());
      // status.runId 与本 run 不一致 = 本 run 已被更新的 run 取代（另一端
      // 重新发送）；本会话已无 live run 同理。两种情况都不续传，只结算
      // 残留的工具卡片——部分内容服务端已写库，重新进入会话即可看到。
      const superseded = !!status.runId && !!liveRunId && status.runId !== liveRunId;
      if (!status.running || superseded) {
        if (isStaleRun()) {
          // 后台会话：结算与提示都不落 UI（guarded* 会被拦掉），只以服务端
          // 实况校正 Map。
          void reconcileAgentRunState(convIdAtStart);
          return false;
        }
        finalizeToolCards(i18n.t('agent:agent_loop.stopped', { reason: 'connection lost', defaultValue: 'Agent stopped: connection lost' }));
        if (turnUsage && textId) {
          guardedUpdate(textId, {
            ...this.buildChatMessage(textBuffer, 'text'),
            _id: textId,
            usage: turnUsage,
          } as any);
        }
        return false;
      }
      if (isStaleRun()) {
        // 用户已切走但服务端 run 仍在：后台静默续连。不显示重连提示
        // （guardedAppend 会被 isStaleRun 拦掉）；续连期间 per-session Map
        // 由 onEvent 里的 syncRunState 实时更新，重入会话时视图照常恢复。
        // 续连结束（终态/重连耗尽）后 finally 的 reconcile 会按服务端实况
        // 收敛 Map；attached 复位为 false，重入走 probe + resumeServerRun。
        try {
          await attachAgentLoopWithReconnect(this.getServerSessionId(), {
            onEvent,
            ...(status.runId ? { runId: status.runId } : {}),
            ...(runSignal ? { signal: runSignal } : {}),
          });
        } catch {
          // 后台续连被中止（runSignal abort 等）：由 finally 的 reconcile 收敛
        }
        void reconcileAgentRunState(convIdAtStart);
        return true;
      }
      setReconnectNotice('reconnecting', 'Connection lost, reconnecting…');
      const { gaveUp, settled } = await attachAgentLoopWithReconnect(this.getServerSessionId(), {
        onEvent: onAttachEvent,
        ...(status.runId ? { runId: status.runId } : {}),
        ...(runSignal ? { signal: runSignal } : {}),
        onRetry: () => {
          reconnectRestored = false;
          setReconnectNotice('reconnecting', 'Connection lost, reconnecting…');
        },
      });
      if (gaveUp && !isStaleRun()) {
        setReconnectNotice('reconnect_failed', 'Reconnect failed. The agent is still running on your computer — refresh this conversation later to see the full result.');
      }
      // 重连期间 run 已结束但终态事件已错过（服务端结算后 /events 不再回放，
      // helper 走 stopped 探测路径返回 settled:true）：结算卡片与 usage，
      // 避免永久转圈、提示冻结在「正在重连」；最终内容服务端已写库。
      if (settled && !sawTerminal && !isStaleRun()) {
        finalizeToolCards(i18n.t('agent:agent_loop.stopped', { reason: 'connection lost', defaultValue: 'Agent stopped: connection lost' }));
        if (turnUsage && textId) {
          guardedUpdate(textId, {
            ...this.buildChatMessage(textBuffer, 'text'),
            _id: textId,
            usage: turnUsage,
          } as any);
        }
        setReconnectNotice('reconnect_settled', 'The task finished while reconnecting — refresh this conversation to see the full result.');
      }
      return true;
    };

    try {
      if (attaching) {
        // Re-attach: the server replays every buffered event of the live run,
        // so the same onEvent handler rebuilds the bubbles with the same ids.
        // Mark the session even though we didn't start the run: after a page
        // reload the in-memory guard set is empty, and the server is still the
        // single writer for this conversation — the client must not full-sync.
        chatActions.markServerAgentRun?.(this.getServerSessionId());
        // 重入会话强制全量回放：切走期间旧连接（僵尸流）可能已把 seq 游标推过
        // tool.result 等事件（其 UI 写入被 isStaleRun 拦掉），增量续流会让恢复
        // 出的「调用中」工具卡片永远停在 running——工具结果事件被游标过滤掉，
        // 新实例又没有该 callId 的卡片句柄。全量回放按 _id 幂等去重
        // （useMessages.appendMsg），快照里的卡片被原地更新为终态。
        resetAgentLoopSeq(this.getServerSessionId());
        // 断线自动续流（二期 A#3）：手机切后台 / 锁屏 / 蜂窝与 Wi-Fi 切换都会掐掉
        // SSE，而服务端 run 仍在继续并写库。原实现掉线即抛错，UI 永久停在半截答案
        // 上。这里按 seq 游标退避重连，只补掉线期间漏掉的事件。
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
        chatActions.markServerAgentRun?.(this.getServerSessionId());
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
            'pdf_list_comments',
            'pdf_add_comments',
            'pdf_remove_comment',
            'mcp:*',
            'delegate',
            ...(canRegisterDeskBrowserTools() ? DESK_BROWSER_TOOL_NAMES : []),
          ],
          // Always send a project id: 0 = default project, whose root the
          // server resolves from ~/.Sally/config/default-project.json.
          projectId: chatActions.currentProject?.id ?? 0,
          // Permission preset chosen in the composer dropdown; read at run
          // start so a mid-run switch does not affect the running loop.
          permissionMode: getPermissionMode(),
          ...(model ? { model } : {}),
          ...(provider ? { provider } : {}),
          ...(await this.getAgentLoopRunExtras()),
          // Tree snapshot so the SERVER can append this run's messages to the
          // conversation tree — fork branches survive a run whose client
          // detached (design doc §4.2 树快照).
          ...(chatActions.chatTree ? {
            treeSnapshot: serializeTree(chatActions.chatTree),
            treeTurnId: chatActions.chatTree.currentTurnId ?? null,
          } : {}),
        }, { onEvent, ...(runSignal ? { signal: runSignal } : {}) });
        // 流干净结束（如代理掐断空闲连接）但没收到 loop.done → 断线兜底探测续传。
        await resumeAfterStreamEnd();
        }
    } catch (error: any) {
      // Stream died without a loop.done (network drop, HTTP error): settle
      // the UI anyway so no tool card keeps spinning after the run is gone.
      if (!attaching && await resumeAfterStreamEnd()) {
        // 断线兜底已接管：终态经续传渲染（或重连耗尽后已提示用户稍后
        // 刷新），不再按连接错误结算、不向调用方抛错。
        return;
      }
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
      if (!isStaleRun()) {
        // 仍是当前会话：终态同时落 Map 与全局 UI
        updateAgentRunState(convIdAtStart, { running: false, attached: false, status: 'done', activity: null, typing: false });
        setAgentActivity?.(null);
        setTyping(false);
        setStatus('done');
      } else {
        // 后台会话：全局 UI 不归本实例管（切走的会话由 chatContext 的切换
        // 同步负责）；监控状态以服务端实况校正。
        void reconcileAgentRunState(convIdAtStart);
      }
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
    const sessionId = this.getServerSessionId();
    // 本会话已有活跃 SSE 流在喂数据（attached=true，切回会话后僵尸流的
    // isStaleRun 自动解除、恢复 UI 写入）：无需再 attach。running=true 但
    // attached=false（后台续连耗尽/流死亡）则继续走探测重连，不能跳过。
    if (isSessionRunning(sessionId) && getAgentRunState(sessionId)?.attached) return false;
    const status = await getAgentLoopStatus(sessionId);
    if (!status.running) return false;
    this.stopped = false;
    try {
      // runId 用于校验续流游标：seq 是 per-run 计数，轮次不同必须全量回放
      await this.runServerAgentLoop(null as any, { attach: true, ...(status.runId ? { runId: status.runId } : {}) });
      return true;
    } catch (error) {
      console.warn('[sally-chat] re-attach failed', error);
      return false;
    }
  };
}

