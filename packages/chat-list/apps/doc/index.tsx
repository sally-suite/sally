/**
 * Word document add-in entry.
 *
 * - createMemoryRouter for Office / WPS / OnlyOffice / Google Docs iframes (no URL bar).
 * - Secondary routes are lazy-loaded to shrink the initial bundle.
 * - export render() for hosts to call after ready (e.g. Office.onReady).
 */
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, createRoutesFromElements, Route } from 'react-router-dom';

import { plugins } from 'chat-list/plugins/doc';
import { init } from 'chat-list/service/log';
import ChatList from 'chat-list/pages/chat-panel';
import Main from 'chat-list/components/main';
import { MEMORY_CHAT_PROJECT_PATH } from 'chat-list/apps/shared/memory-chat-project-route';

import 'chat-list/components/icon/svg-icons-register';
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/chatui-theme.less';
import 'chat-list/assets/css/editor.less';
import 'chat-list/assets/css/markdown.less';
import 'chat-list/locales/i18n';

/**
 * Routes (navigate from chat UI):
 * - /, /p/:projectId/*, /:agent/* — chat; /p/:id is current project; /:agent/* switches agent
 * - /create-agent, /setting/:id — custom agents
 * - /python-editor, /javascript-editor — run code from markdown blocks
 * - /bookmarks/:agent, /history/:agent — bookmarks and history
 * - /prompt-manage, /skill-manage, /skill-store — prompts and skills
 */
const router = createMemoryRouter(
  createRoutesFromElements(
    <>
      {/* Register /p/:projectId before /:agent/* so `p` is not treated as an agent slug */}
      <Route path="/" element={<ChatList />} />
      <Route path={MEMORY_CHAT_PROJECT_PATH} element={<ChatList />} />
      <Route path="/:agent/*" element={<ChatList />} />

      <Route path="/create-agent" lazy={() => import('chat-list/pages/create-agent').then(m => ({ Component: m.default }))} />
      <Route path="/setting/:id" lazy={() => import('chat-list/pages/create-agent').then(m => ({ Component: m.default }))} />

      <Route path="/python-editor" lazy={() => import('chat-list/pages/python-editor').then(m => ({ Component: m.default }))} />
      <Route path="/javascript-editor" lazy={() => import('chat-list/pages/javascript-editor').then(m => ({ Component: m.default }))} />

      <Route path="/bookmarks/:agent" lazy={() => import('chat-list/components/bookmarks').then(m => ({ Component: m.default }))} />
      <Route path="/history/:agent" lazy={() => import('chat-list/components/chat-history').then(m => ({ Component: m.default }))} />

      <Route path="/prompt-manage" lazy={() => import('chat-list/pages/prompt-manage').then(m => ({ Component: m.default }))} />
      <Route path="/skill-manage" lazy={() => import('chat-list/pages/skill-manage').then(m => ({ Component: m.default }))} />
      <Route path="/skill-store" lazy={() => import('chat-list/pages/skill-store').then(m => ({ Component: m.default }))} />
      <Route path="/agent-store" lazy={() => import('chat-list/pages/agent-store').then(m => ({ Component: m.default }))} />
    </>
  ),
  {
    basename: '/',
  }
);

/** Mount into #root; called by office-chat / wps-doc / doc-chat / only-chat when ready. */
export const render = () => {
  init();
  const container = document.getElementById('root');
  if (!container) return;
  const root = createRoot(container);
  root.render(<Main router={router} docType="doc" plugins={plugins} />);
};