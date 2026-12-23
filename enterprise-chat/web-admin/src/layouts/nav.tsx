import React from 'react';
import { LayoutDashboard, Users, Cpu, Settings, FileSpreadsheet, FileText, FileCode, Mail, Wand2, BarChart3, SlidersHorizontal, History, Bot, BotMessageSquare, Plug, PlugZap, Sparkles, Wrench, Puzzle, ScrollText, AlertTriangle, Image as ImageIcon } from 'lucide-react';


export interface NavItem {
  id: string;
  /** i18n key inside the `nav` namespace (see src/locales) */
  labelKey: string;
  icon: React.ReactNode;
  path: string;
}

// A collapsible parent entry that groups related nav items (rendered by the
// layout as an expandable submenu).
export interface NavGroup {
  id: string;
  /** i18n key inside the `nav` namespace (see src/locales) */
  labelKey: string;
  icon: React.ReactNode;
  children: NavItem[];
}

export type NavEntry = NavItem | NavGroup;

export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return (entry as NavGroup).children !== undefined;
}

// Central navigation config for the admin layout.
export const navItems: NavEntry[] = [
  { id: 'dashboard', labelKey: 'dashboard', icon: <LayoutDashboard className="h-4 w-4" />, path: '/' },
  { id: 'usage', labelKey: 'usage', icon: <BarChart3 className="h-4 w-4" />, path: '/usage' },
  { id: 'users', labelKey: 'users', icon: <Users className="h-4 w-4" />, path: '/users' },
  { id: 'models', labelKey: 'models', icon: <Cpu className="h-4 w-4" />, path: '/models' },
  { id: 'model-config', labelKey: 'model-config', icon: <SlidersHorizontal className="h-4 w-4" />, path: '/model-config' },
  { id: 'image-models', labelKey: 'image-models', icon: <ImageIcon className="h-4 w-4" />, path: '/image-models' },
  { id: 'skills', labelKey: 'skills', icon: <Wand2 className="h-4 w-4" />, path: '/skills' },
  { id: 'format-presets', labelKey: 'format-presets', icon: <FileText className="h-4 w-4" />, path: '/format-presets' },
  { id: 'agents', labelKey: 'agents', icon: <Bot className="h-4 w-4" />, path: '/agents' },
  { id: 'agents-builtin', labelKey: 'agents-builtin', icon: <BotMessageSquare className="h-4 w-4" />, path: '/agents/builtin' },
  { id: 'user-prompts', labelKey: 'user-prompts', icon: <Sparkles className="h-4 w-4" />, path: '/user-prompts' },
  { id: 'tools', labelKey: 'tools', icon: <Wrench className="h-4 w-4" />, path: '/tools' },
  { id: 'mcp', labelKey: 'mcp', icon: <Plug className="h-4 w-4" />, path: '/mcp' },
  { id: 'sessions', labelKey: 'sessions', icon: <History className="h-4 w-4" />, path: '/sessions' },
  { id: 'audit-logs', labelKey: 'audit-logs', icon: <ScrollText className="h-4 w-4" />, path: '/audit-logs' },
  { id: 'error-logs', labelKey: 'error-logs', icon: <AlertTriangle className="h-4 w-4" />, path: '/error-logs' },
  { id: 'email-config', labelKey: 'email-config', icon: <Mail className="h-4 w-4" />, path: '/email-config' },
  { id: 'onlyoffice-config', labelKey: 'onlyoffice-config', icon: <PlugZap className="h-4 w-4" />, path: '/onlyoffice-config' },
  {
    id: 'plugins',
    labelKey: 'plugins',
    icon: <Puzzle className="h-4 w-4" />,
    children: [
      { id: 'add-in-office', labelKey: 'add-in-office', icon: <FileSpreadsheet className="h-4 w-4" />, path: '/add-in-office' },
      { id: 'add-in-outlook', labelKey: 'add-in-outlook', icon: <Mail className="h-4 w-4" />, path: '/add-in-outlook' },
      { id: 'add-in-wps', labelKey: 'add-in-wps', icon: <FileText className="h-4 w-4" />, path: '/add-in-wps' },
      { id: 'add-in-onlyoffice', labelKey: 'add-in-onlyoffice', icon: <FileCode className="h-4 w-4" />, path: '/add-in-onlyoffice' },
    ],
  },
  { id: 'config', labelKey: 'config', icon: <Settings className="h-4 w-4" />, path: '/config' },
];
