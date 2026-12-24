/**
 * 协作模式面板薄入口（webpack.enter.config.js SubPages 独立入口，构建为 collab.html）。
 *
 * 核心组件在 chat-list/apps/collab-panel（与主应用共用组件链、单实例依赖），
 * 这里只负责：加载全局样式 + 解析 URL 参数 + 渲染。
 *
 * 由 doc-chat/index.tsx 的 "sally.collab" 菜单经 openSidebar() 以 panelRight
 * 打开：collab.html?projectId=&filePath=&lang=&shareToken=&token=。
 */

import React from 'react';
import { createRoot } from 'react-dom/client';

// 全局样式（与主面板 apps/doc/index.tsx 相同的副作用导入）
import 'chat-list/components/icon/svg-icons-register';
import 'chat-list/assets/css/global.css';
import 'chat-list/assets/css/common.less';
import 'chat-list/assets/css/chatui-theme.less';
import 'chat-list/assets/css/editor.less';
import 'chat-list/assets/css/markdown.less';
import 'chat-list/locales/i18n';

import { CollabPanel } from 'chat-list/apps/collab-panel';

const params = new URLSearchParams(window.location.search);

// DS 把面板窗口当插件窗口握手时会调用 Asc.plugin.init()（未定义会报错），留空即可
const Asc = (window as any).Asc;
if (Asc?.plugin) {
  Asc.plugin.init = function () {
    /* 面板无需初始化逻辑 */
  };
}

const rootEl = document.getElementById('root');
if (rootEl) {
  document.getElementById('loading')?.remove();
  createRoot(rootEl).render(
    <CollabPanel
      projectId={Number(params.get('projectId') || NaN)}
      filePath={(params.get('filePath') || '').replace(/^\//, '')}
      shareToken={(params.get('shareToken') || '').trim()}
      lang={(params.get('lang') || 'zh-CN').toLowerCase()}
    />
  );
}
