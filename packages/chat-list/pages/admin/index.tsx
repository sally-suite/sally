import React from 'react';
import { Settings, FileCode, Puzzle, Wand2, BrainCircuit, ChevronLeft, Sliders, ScrollText } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';

type AdminTab = 'models' | 'add-in-office' | 'add-in-wps' | 'skills' | 'memories' | 'config' | 'licenses';

interface NavItem {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    path: string;
}

const navItems: NavItem[] = [
    { id: 'models', label: '模型', icon: <Settings className="h-5 w-5" />, path: '/admin/models' },
    { id: 'skills', label: '技能', icon: <Wand2 className="h-5 w-5" />, path: '/admin/skills' },
    { id: 'memories', label: '记忆', icon: <BrainCircuit className="h-5 w-5" />, path: '/admin/memories' },
    { id: 'config', label: '配置', icon: <Sliders className="h-5 w-5" />, path: '/admin/config' },
    { id: 'add-in-office', label: 'Office 插件', icon: <FileCode className="h-5 w-5" />, path: '/admin/add-in-office' },
    { id: 'add-in-wps', label: 'WPS 插件', icon: <Puzzle className="h-5 w-5" />, path: '/admin/add-in-wps' },
    { id: 'licenses', label: 'Licenses', icon: <ScrollText className="h-5 w-5" />, path: '/admin/licenses' },
];

export default function AdminPage() {
    const navigate = useNavigate();

    return (
        <div className="flex h-screen w-full bg-background overflow-hidden">
            {/* Left Sidebar */}
            <aside className="w-64 border-r bg-muted/30 flex flex-col flex-shrink-0">
                {/* Sidebar Header */}
                <div className="p-4 border-b flex items-center gap-2">
                    <button
                        onClick={() => navigate('/')}
                        className="p-1 rounded-md hover:bg-accent hover:text-accent-foreground transition-colors"
                        title="Back"
                    >
                        <ChevronLeft className="h-5 w-5" />
                    </button>
                    <h2 className="text-lg font-semibold">设置</h2>
                </div>

                {/* Navigation */}
                <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                    {navItems.map((item) => (
                        <NavLink
                            key={item.id}
                            to={item.path}
                            className={({ isActive }) =>
                                cn(
                                    "flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm text-left transition-colors",
                                    isActive
                                        ? "bg-primary/10 text-primary font-medium"
                                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                                )
                            }
                        >
                            {item.icon}
                            <span>{item.label}</span>
                        </NavLink>
                    ))}
                </nav>
            </aside>

            {/* Right Content Area */}
            <main className="flex-1 flex flex-col overflow-hidden">
                <Outlet />
            </main>
        </div>
    );
}