import React from 'react';
import { LayoutDashboard, Users, Cpu, Settings, FileSpreadsheet, FileText, FileCode, Wand2, BarChart3 } from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  path: string;
}

// Central navigation config for the admin layout.
export const navItems: NavItem[] = [
  { id: 'dashboard', label: '概览', icon: <LayoutDashboard className="h-4 w-4" />, path: '/' },
  { id: 'users', label: '用户管理', icon: <Users className="h-4 w-4" />, path: '/users' },
  { id: 'models', label: '模型管理', icon: <Cpu className="h-4 w-4" />, path: '/models' },
  { id: 'skills', label: '技能管理', icon: <Wand2 className="h-4 w-4" />, path: '/skills' },
  { id: 'usage', label: '用量统计', icon: <BarChart3 className="h-4 w-4" />, path: '/usage' },
  // { id: 'config', label: '站点配置', icon: <Settings className="h-4 w-4" />, path: '/config' },
  { id: 'add-in-office', label: 'Office 插件', icon: <FileSpreadsheet className="h-4 w-4" />, path: '/add-in-office' },
  { id: 'add-in-wps', label: 'WPS 插件', icon: <FileText className="h-4 w-4" />, path: '/add-in-wps' },
  { id: 'add-in-onlyoffice', label: 'OnlyOffice 插件', icon: <FileCode className="h-4 w-4" />, path: '/add-in-onlyoffice' },
];
