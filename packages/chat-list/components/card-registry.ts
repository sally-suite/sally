/**
 * Registry mapping server-pushed UI card names ('ui.card' events) to React
 * card components. Extension point for server-side tools that render chat
 * cards: a tool calls ui.showCard('name', data) on the server; the frontend
 * looks the name up here. Unregistered names degrade to a plain message.
 * @module components/card-registry
 */

import React from 'react';
import { ShellApprovalCard, type ShellApprovalCardProps } from './card-shell-approval';

export type ServerCardComponent = React.ComponentType<{ data: any; title?: string }>;

const registry = new Map<string, ServerCardComponent>();

export function registerServerCard(name: string, component: ServerCardComponent): void {
  registry.set(name, component);
}

export function getServerCard(name: string): ServerCardComponent | undefined {
  return registry.get(name);
}

// 服务端持久化的审批卡（session-persist 把 approval.request 事件落库为
// { type:'card', serverCard:{ name:'shell_approval', data:props } }）：切换
// 会话/刷新后恢复的消息列表按 serverCard 元数据还原为交互卡。注册放在
// registry 本身（而非插件入口），保证所有构建入口加载渲染器时即生效。
// （.ts 文件不能写 JSX，用 createElement。）
registerServerCard('shell_approval', ({ data }) =>
  React.createElement(ShellApprovalCard, (data ?? {}) as ShellApprovalCardProps)
);