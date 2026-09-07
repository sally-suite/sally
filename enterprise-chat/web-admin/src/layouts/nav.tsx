import React from 'react';
import { LayoutDashboard, Users, Cpu, Settings, FileSpreadsheet, FileText, FileCode, Wand2, BarChart3, SlidersHorizontal, History, Bot, BotMessageSquare, Plug, Sparkles, Wrench, Puzzle } from 'lucide-react';


export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  path: string;
}

// A collapsible parent entry that groups related nav items (rendered by the
// layout as an expandable submenu).
export interface NavGroup {
  id: string;
  label: string;
  icon: React.ReactNode;
  children: NavItem[];
}

export type NavEntry = NavItem | NavGroup;

export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return (entry as NavGroup).children !== undefined;
}

// Central navigation config for the admin layout.
export const navItems: NavEntry[] = [
  { id: 'dashboard', label: '概览', icon: <LayoutDashboard className="h-4 w-4" />, path: '/' },
  { id: 'usage', label: '用量统计', icon: <BarChart3 className="h-4 w-4" />, path: '/usage' },
  { id: 'users', label: '用户管理', icon: <Users className="h-4 w-4" />, path: '/users' },
  { id: 'models', label: '模型管理', icon: <Cpu className="h-4 w-4" />, path: '/models' },
  { id: 'model-config', label: '模型配置', icon: <SlidersHorizontal className="h-4 w-4" />, path: '/model-config' },
  { id: 'skills', label: '技能管理', icon: <Wand2 className="h-4 w-4" />, path: '/skills' },
  { id: 'format-presets', label: '排版模板', icon: <FileText className="h-4 w-4" />, path: '/format-presets' },
  { id: 'agents', label: '自定义智能体管理', icon: <Bot className="h-4 w-4" />, path: '/agents' },
  { id: 'agents-builtin', label: '内置智能体定制', icon: <BotMessageSquare className="h-4 w-4" />, path: '/agents/builtin' },
  { id: 'user-prompts', label: '快捷提示词管理', icon: <Sparkles className="h-4 w-4" />, path: '/user-prompts' },
  { id: 'tools', label: '工具管理', icon: <Wrench className="h-4 w-4" />, path: '/tools' },
  { id: 'mcp', label: 'MCP 管理', icon: <Plug className="h-4 w-4" />, path: '/mcp' },
  { id: 'sessions', label: '会话日志', icon: <History className="h-4 w-4" />, path: '/sessions' },
  { id: 'config', label: '站点配置', icon: <Settings className="h-4 w-4" />, path: '/config' },
  {
    id: 'plugins',
    label: '插件管理',
    icon: <Puzzle className="h-4 w-4" />,
    children: [
      { id: 'add-in-office', label: 'Office 插件', icon: <FileSpreadsheet className="h-4 w-4" />, path: '/add-in-office' },
      { id: 'add-in-wps', label: 'WPS 插件', icon: <FileText className="h-4 w-4" />, path: '/add-in-wps' },
      { id: 'add-in-onlyoffice', label: 'OnlyOffice 插件', icon: <FileCode className="h-4 w-4" />, path: '/add-in-onlyoffice' },
    ],
  },
];
