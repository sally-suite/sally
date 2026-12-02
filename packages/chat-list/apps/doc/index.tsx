/**
 * 文档（Word）插件应用入口
 *
 * - 使用 createMemoryRouter 创建内存路由，适配 Office / WPS / OnlyOffice / Google Docs
 *   等宿主插件场景（插件运行在 iframe 中，无法感知地址栏，路由只能通过代码 navigate 跳转）；
 * - 除聊天主界面外，其余二级页面均采用懒加载（lazy），按需分包、减小首屏体积；
 * - 导出 render()，由各宿主平台在初始化完成后调用（如 Office.onReady）。
 */
import React from 'react';

import { createRoot } from 'react-dom/client';
import { createMemoryRouter, createRoutesFromElements, Route } from 'react-router-dom';

// docType 为 doc 的 Agent 插件列表（Home / Vision / Image / Infographic / Eric）
import { plugins } from 'chat-list/plugins/doc';

// 日志上报服务初始化
import { init } from 'chat-list/service/log';
// 聊天主界面（对话区 + 右侧导航栏）
import ChatList from 'chat-list/pages/chat-panel';
// 应用根组件：统一包裹全局 Provider（User / Chat / 站点配置 / 主题）并挂载路由
import Main from 'chat-list/components/main';
import { MEMORY_CHAT_PROJECT_PATH } from 'chat-list/apps/shared/memory-chat-project-route';

// 图标注册（副作用导入）
import 'chat-list/components/icon/svg-icons-register';
// 全局样式（副作用导入）
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/chatui-theme.less';
import 'chat-list/assets/css/editor.less';
import 'chat-list/assets/css/markdown.less';
// 多语言（i18n）初始化（副作用导入）
import 'chat-list/locales/i18n';

/**
 * 应用路由
 *
 * 各路由由聊天界面中的组件触发 navigate 跳转：
 * - "/" "/p/:projectId/*" "/:agent/*"  聊天主界面；内存路由内 `/p/:id` 表示当前项目（与主站语义一致）；
 *   "/:agent/*" 用于切换 Agent（如 /sally-doc）；
 * - "/create-agent" "/setting/:id"    新建 / 编辑自定义 Agent（/setting/:id 编辑已有 Agent）；
 * - "/python-editor" "/javascript-editor"  Markdown 代码块中运行 Python / JavaScript/VBA 代码；
 * - "/bookmarks/:agent" "/history/:agent"  收藏与会话历史；
 * - "/prompt-manage"                  提示词管理；
 * - "/skill-manage" "/skill-store"    技能管理 / 技能商店。
 */
const router = createMemoryRouter(
  createRoutesFromElements(
    <>
      {/* 聊天主界面 — `/p/:projectId` 须在 `/:agent/*` 之前，避免把 `p` 当成 agent */}
      <Route path="/" element={<ChatList />} />
      <Route path={MEMORY_CHAT_PROJECT_PATH} element={<ChatList />} />
      <Route path="/:agent/*" element={<ChatList />} />

      {/* 自定义 Agent：新建与编辑 */}
      <Route path="/create-agent" lazy={() => import('chat-list/pages/create-agent').then(m => ({ Component: m.default }))} />
      <Route path="/setting/:id" lazy={() => import('chat-list/pages/create-agent').then(m => ({ Component: m.default }))} />

      {/* 代码编辑页面 */}
      <Route path="/python-editor" lazy={() => import('chat-list/pages/python-editor').then(m => ({ Component: m.default }))} />
      <Route path="/javascript-editor" lazy={() => import('chat-list/pages/javascript-editor').then(m => ({ Component: m.default }))} />

      {/* 收藏与会话历史 */}
      <Route path="/bookmarks/:agent" lazy={() => import('chat-list/components/bookmarks').then(m => ({ Component: m.default }))} />
      <Route path="/history/:agent" lazy={() => import('chat-list/components/chat-history').then(m => ({ Component: m.default }))} />

      {/* 提示词与技能管理 */}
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

/**
 * 应用渲染入口
 * 由宿主平台（office-chat / wps-doc / doc-chat / only-chat）在就绪后调用。
 */
export const render = () => {
  // 初始化日志上报
  init();
  // 将应用挂载到 index.html 中的 #root 容器
  const container: any = document.getElementById('root');
  const root = createRoot(container);
  root.render(<Main router={router} docType="doc" plugins={plugins} />);
};
