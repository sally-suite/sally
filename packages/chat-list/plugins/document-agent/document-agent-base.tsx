import React from 'react';
import { Bot } from 'lucide-react';
import {
  ChatPluginBase,
  DataContextItem,
  DocType,
  IChatPlugin,
  ITool,
} from 'chat-list/types/plugin';
import { ToolFunctinCall } from 'chat-list/types/chat';
import { IChatMessage } from 'chat-list/types/message';
import ContextChat from 'chat-list/components/context-chat';
import CardPrompts from 'chat-list/components/card-prompts';
import CardSkills from 'chat-list/components/card-skills';
import { getDocumentSession } from 'chat-list/utils/document-session';
import { DOCUMENT_AGENT_ACTION } from './constants';
import { formatAgentMentionForPlugin, messageMentionsPlugin } from 'chat-list/utils/agent-mention';
import api from '@api/index';
import {
  acquireDocumentLeaseScope,
  releaseDocumentLeaseScope,
  type DocumentLeaseScope,
} from 'chat-list/utils/document-lease.enter';
import {
  inferDocumentToolLeaseScopes,
  isDocumentMutatingTool,
} from 'chat-list/utils/document-tool-lease';
import { safeParseToolArguments } from 'chat-list/utils';
import {
  shouldBroadcastDocumentAgentStart,
  shouldRequireDocAgentMention,
  shouldUseDocumentToolLeases,
  hasDocumentAgentImplicitIntent,
} from 'chat-list/utils/document-collaboration';
import { waitForOnlyOfficeDocumentApi } from 'chat-list/utils/onlyoffice-enterprise-connector';

/**
 * Document workspace agent: frontend loop (ChatPluginBase).
 * Server coordinates presence, leases, and shared chat in later phases.
 */
export abstract class DocumentAgentBase extends ChatPluginBase implements IChatPlugin {
  abstract readonly documentDocType: DocType;
  /** Tool ids enabled for this agent — must be a class field (not a getter); ChatPluginBase sets `tools = []` on the instance and shadows getters. */
  abstract tools: string[];
  abstract instruction: string;

  name = 'Assistant';
  icon = Bot;
  action = DOCUMENT_AGENT_ACTION;
  mode = 'chat' as const;
  placeholder = '描述需要如何修改文档…';
  description = 'Document co-editing assistant';

  /** Collaboration hint shown under the cards, per document type. */
  protected getCollaborationHint(): string {
    const mention = formatAgentMentionForPlugin(this);
    switch (this.documentDocType) {
      case 'doc':
        return `可根据文档结构（锚点 § / 表格 T）修改当前文件。多人同时在线时请 ${mention} 并说明修改范围。`;
      case 'sheet':
        return `可根据表格结构（单元格区域）修改当前文件。多人同时在线时请 ${mention} 并说明修改范围。`;
      case 'slide':
        return `可根据幻灯片结构（页码）修改当前文件。多人同时在线时请 ${mention} 并说明修改范围。`;
      default:
        return `可根据文档结构修改当前文件。多人同时在线时请 ${mention} 并说明修改范围。`;
    }
  }

  introduce = () => (
    <>
      <CardPrompts />
      <CardSkills />
      <p className="text-sm text-gray-500 dark:text-slate-400 px-2">
        {this.getCollaborationHint()}
      </p>
    </>
  );

  renderMessageContext = (context: string, items?: DataContextItem[]) => (
    <ContextChat content={context} items={items} />
  );

  injectContext = async () => {
    const session = getDocumentSession();
    if (!session) {
      return 'CONTEXT:\n\nNo active document session.';
    }
    return [
      'CONTEXT:',
      '',
      'You are assisting on a single office file in an OnlyOffice co-editing session.',
      `Project id: ${session.projectId}`,
      `File (project-relative): ${session.filePath}`,
      `File name: ${session.fileName}`,
      `Online editors (approx): ${session.onlineCount}`,
      '',
      'Follow ANCHOR PROTOCOL in your system instructions when choosing anchors.',
      'When multiple users are online, only change regions the user asked for; avoid overlapping edits.',
    ].join('\n');
  };

  /** Solo: any message; multi-user: require @docagent (plugin action). */
  protected shouldRunDocumentAgent(message: IChatMessage): boolean {
    if (message.role !== 'user') return false;
    const text = String(message.content || message.text || '');
    if (!text.trim()) return false;

    const session = getDocumentSession();
    if (!session) return false;

    // Only the tab that sent the message runs the agent loop (thread-sync stamps origin).
    const origin = (message as IChatMessage & { documentBrowserSessionId?: string })
      .documentBrowserSessionId;
    if (origin && origin !== session.browserSessionId) {
      return false;
    }

    const editors = session.onlineCount ?? 1;
    const mode = session.chatMode ?? 'room';
    if (!shouldRequireDocAgentMention(mode, editors)) return true;
    if (hasDocumentAgentImplicitIntent(message)) return true;

    return messageMentionsPlugin(message, this);
  }

  onReceive = async (message: IChatMessage) => {
    if (!this.shouldRunDocumentAgent(message)) {
      return;
    }
    const session = getDocumentSession();
    const mode = session?.chatMode ?? 'room';
    const editors = session?.onlineCount ?? 1;
    if (
      session &&
      shouldBroadcastDocumentAgentStart(mode, editors) &&
      session.browserSessionId
    ) {
      void api
        .documentAgentStart({
          projectId: session.projectId,
          filePath: session.filePath,
          executorSessionId: session.browserSessionId,
          messageId: message._id,
          ...(session.shareToken ? { shareToken: session.shareToken } : {}),
        })
        .catch((e) => console.warn('[document-agent] agent/start failed', e));
    }
    const { setTyping, appendMsg } = this.context;
    setTyping(true);
    const body = String(message.content ?? message.text ?? '').trim();
    if (!body) {
      message.content = '请根据当前文档继续处理。';
      message.text = message.content;
    }

    return await super.onReceive(message);
  };

  async handleTools(
    tool_call: ToolFunctinCall,
    toolMap: { [x: string]: ITool },
    message: unknown,
    dataContext: unknown,
    runToken?: number,
  ) {
    const session = getDocumentSession();
    const multi = shouldUseDocumentToolLeases(session?.onlineCount ?? 1);
    const name = tool_call.function.name;
    const args = safeParseToolArguments(tool_call.function.arguments) as Record<string, unknown>;
    const scopes: DocumentLeaseScope[] = multi ? inferDocumentToolLeaseScopes(name, args) : [];
    const held: DocumentLeaseScope[] = [];

    if (session && isDocumentMutatingTool(name)) {
      if (session.canEdit === false) {
        return `${name} skipped: read-only access — you can ask for suggestions but cannot apply edits to the document.`;
      }
      const ready = await waitForOnlyOfficeDocumentApi();
      if (!ready) {
        return `${name} skipped: OnlyOffice document API is not ready yet (wait for the editor to finish loading).`;
      }
    }

    if (scopes.length > 0) {
      for (const scope of scopes) {
        const lease = await acquireDocumentLeaseScope(scope);
        if (!lease.ok) {
          const label = scope.kind === 'document' ? 'document' : `${scope.kind} ${scope.key}`;
          return `${name} skipped: ${label} is locked by ${lease.holderEmail || 'another user'}. Coordinate in chat or choose another region.`;
        }
        held.push(scope);
      }
    }

    try {
      return await super.handleTools(tool_call, toolMap, message, dataContext, runToken);
    } finally {
      for (const scope of held) {
        void releaseDocumentLeaseScope(scope);
      }
    }
  }
}
