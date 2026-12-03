import React, { useEffect } from 'react';

import { createRoot } from 'react-dom/client';
import { init } from 'chat-list/service/log';
import { UserProvider } from 'chat-list/store/userContext';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import 'chat-list/components/icon/svg-icons-register';
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/chatui-theme.less';
import 'chat-list/assets/css/editor.less';
import 'chat-list/assets/css/markdown.less';

import { DocType, IChatPlugin } from 'chat-list/types/plugin';
import { TooltipProvider } from 'chat-list/components/ui/tooltip';
import 'chat-list/locales/i18n';
import { useTranslation } from 'react-i18next';
import MarkToWord from 'chat-list/pages/mark-to-word';
import { plugins } from 'chat-list/plugins/doc';
import { ChatProvider } from 'chat-list/store/chatContext';
import { AlertProvider } from 'chat-list/components/ui/use-alert';
import { Toaster } from 'chat-list/components/ui/toaster';

const router = createMemoryRouter(
  [
    {
      path: '/',
      element: <MarkToWord hideBack={true} />,
    },
  ],
  {
    basename: '/',
  }
);

interface IMainProps {
  docType: DocType;
  plugins: IChatPlugin[];
}

export default function Main({ docType, plugins }: IMainProps) {
  const { i18n } = useTranslation('base', {
    lng: 'en-US',
  });

  useEffect(() => {
    const loading = document.getElementById('loading');
    if (loading) {
      loading.remove();
    }
  }, []);

  return (
    <React.StrictMode>
      <TooltipProvider>
        <AlertProvider>
          <UserProvider>
            <ChatProvider key={i18n.resolvedLanguage} docType={docType} plugins={plugins}>
              <RouterProvider router={router} />
              <Toaster />
            </ChatProvider>
          </UserProvider>
        </AlertProvider>
      </TooltipProvider>
    </React.StrictMode>
  );
}

export const render = () => {
  init();
  const container = document.getElementById('root');
  if (!container) return;
  const root = createRoot(container);
  root.render(<Main docType="doc" plugins={plugins} />);
};