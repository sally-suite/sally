/**
 * 企业端（enter）的装配文件：
 * 共享编排逻辑在 store/chat-core/use-chat-orchestration.tsx，这里只注入平台差异配置。
 */
import React from 'react';
import api from '@api/index';
import { DocType, IChatPlugin } from 'chat-list/types/plugin';
import { platform } from 'chat-list/utils';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { applyBuiltinOverrides } from 'chat-list/plugins/override';
import { cacheAgentMentionLabel } from 'chat-list/utils/agent-mention';
import { IAgent } from 'chat-list/types/agent';
import { ChatContext, ChatCoreProvider } from 'chat-list/store/chat-core/use-chat-orchestration';
import type { ChatCoreConfig } from 'chat-list/store/chat-core/types';

export { ChatContext };

const ChatProvider = ({
  docType,
  plugins: insidePlugins,
  children,
}: {
  docType: DocType;
  plugins: IChatPlugin[];
  children: React.ReactNode;
}) => {
  const config: ChatCoreConfig = {
    platform: platform(),
    docType,
    // enter 初始 plugins 为空，由 loadAgents（admin overrides + 自定义 agent）填充
    initialPlugins: () => [],
    mcpProxyBaseUrl: () => SHEET_CHAT_SITE || undefined,
    loadProjectsOnAuth: true,
    // 管理员配置的 built-in agent 覆盖（enterprise-only）；失败时退回内置默认
    resolveBasePlugins: async (insidePlugins, type) => {
      try {
        const overrides = (await api.getBuiltinAgentConfigs({ type })) as Partial<IAgent>[];
        if (!Array.isArray(overrides) || overrides.length === 0) {
          return [...insidePlugins];
        }
        const merged = applyBuiltinOverrides([...insidePlugins], overrides);
        // Persist the overridden @handle so the document workspace chat gate /
        // roster can display it synchronously on first paint.
        const primary = merged[0];
        const handle = (primary?.name || '').trim().replace(/\s+/g, '');
        if (handle) cacheAgentMentionLabel(`@${handle}`);
        return merged;
      } catch (e) {
        console.log('[loadBuiltinOverrides]', e);
        return [...insidePlugins];
      }
    },
    selectFirstAgentOnLoad: true,
    quickReplyAbort: 'mute',
    persistImages: false,
    chatSource: 'chat',
  };
  return (
    <ChatCoreProvider config={config} plugins={insidePlugins}>
      {children}
    </ChatCoreProvider>
  );
};

export { ChatProvider };
