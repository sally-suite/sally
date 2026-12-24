/**
 * desk / office / wps / side / chat 等非企业端的装配文件：
 * 共享编排逻辑在 store/chat-core/use-chat-orchestration.tsx，这里只注入平台差异配置。
 */
import React from 'react';
import { DocType, IChatPlugin } from 'chat-list/types/plugin';
import { platform } from 'chat-list/utils';
import { SHOW_PRIVATE_STATE } from 'chat-list/config/site';
import { getUserPrivacyState } from 'chat-list/service/users';
import CardPriacy from 'chat-list/components/card-privacy';
import { buildChatMessage } from 'chat-list/utils/chat';
import { getMcpProxyBaseUrl } from 'chat-list/utils/mcp-proxy-base';
import { PROJECT_LIST_LOAD_ON_CHAT_AUTH } from 'chat-list/hook/useProject';
import { ChatContext, ChatCoreProvider } from 'chat-list/store/chat-core/use-chat-orchestration';
import type { ChatCoreConfig } from 'chat-list/store/chat-core/types';

export { ChatContext };

const ChatProvider = ({
  docType,
  plugins,
  children,
}: {
  docType: DocType;
  plugins: IChatPlugin[];
  children: React.ReactNode;
}) => {
  const config: ChatCoreConfig = {
    platform: platform(),
    docType,
    // 初始 plugins 即调用方传入的 built-in 列表
    initialPlugins: (insidePlugins) => insidePlugins,
    checkPrivacy: async ({ newChat, appendMsg }) => {
      if (!SHOW_PRIVATE_STATE) {
        return true;
      }
      const privacyState = await getUserPrivacyState();
      if (!privacyState) {
        const msg = buildChatMessage(
          <CardPriacy
            onConfirm={() => {
              newChat();
            }}
          />,
          'card',
          'system'
        );
        appendMsg(msg);
      }
      return privacyState;
    },
    mcpProxyBaseUrl: () => getMcpProxyBaseUrl(),
    loadProjectsOnAuth: PROJECT_LIST_LOAD_ON_CHAT_AUTH,
    quickReplyAbort: 'stop',
    persistImages: true,
  };
  return (
    <ChatCoreProvider config={config} plugins={plugins}>
      {children}
    </ChatCoreProvider>
  );
};

export { ChatProvider };
