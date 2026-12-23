import React from 'react';
import { LayoutDashboard, BarChart3, Cpu, Image, Plug, Sparkles, Wrench, ScrollText, Puzzle, FileSpreadsheet, FileText, FileCode, Settings2 } from 'lucide-react';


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
  { id: 'models', labelKey: 'models', icon: <Cpu className="h-4 w-4" />, path: '/models' },
  { id: 'image-models', labelKey: 'image-models', icon: <Image className="h-4 w-4" />, path: '/image-models' },
  { id: 'user-prompts', labelKey: 'user-prompts', icon: <Sparkles className="h-4 w-4" />, path: '/user-prompts' },
  { id: 'mcp', labelKey: 'mcp', icon: <Plug className="h-4 w-4" />, path: '/mcp' },
  { id: 'error-logs', labelKey: 'error-logs', icon: <ScrollText className="h-4 w-4" />, path: '/error-logs' },
  // { id: 'tools', labelKey: 'tools', icon: <Wrench className="h-4 w-4" />, path: '/tools' },
  {
    id: 'plugins',
    labelKey: 'plugins',
    icon: <Puzzle className="h-4 w-4" />,
    children: [
      { id: 'add-in-office', labelKey: 'add-in-office', icon: <FileSpreadsheet className="h-4 w-4" />, path: '/add-in-office' },
      { id: 'add-in-wps', labelKey: 'add-in-wps', icon: <FileText className="h-4 w-4" />, path: '/add-in-wps' },
      { id: 'add-in-onlyoffice', labelKey: 'add-in-onlyoffice', icon: <FileCode className="h-4 w-4" />, path: '/add-in-onlyoffice' },
    ],
  },
  { id: 'agent-settings', labelKey: 'agent-settings', icon: <Settings2 className="h-4 w-4" />, path: '/agent-settings' },
];

