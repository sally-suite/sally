import React, { useState } from 'react';
import { Settings, FileCode, Puzzle, ChevronLeft } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import ModelsPage from 'chat-list/pages/models';
import Manifest from 'chat-list/pages/add-in-office';
import WpsAddinPage from 'chat-list/pages/add-in-wps';

type AdminTab = 'models' | 'admin-in-office' | 'add-in-wps';

interface NavItem {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
}

const navItems: NavItem[] = [
    { id: 'models', label: 'Models', icon: <Settings className="h-5 w-5" /> },
    { id: 'admin-in-office', label: 'Admin In Office', icon: <FileCode className="h-5 w-5" /> },
    { id: 'add-in-wps', label: 'Add In WPS', icon: <Puzzle className="h-5 w-5" /> },
];

export default function AdminPage() {
    const [activeTab, setActiveTab] = useState<AdminTab>('models');

    const renderContent = () => {
        switch (activeTab) {
            case 'models':
                return <ModelsPage hideBack={true} />;
            case 'admin-in-office':
                return <Manifest />;
            case 'add-in-wps':
                return <WpsAddinPage hideBack={true} />;
            default:
                return null;
        }
    };

    return (
        <div className="flex h-screen w-full bg-background overflow-hidden">
            {/* Left Sidebar */}
            <aside className="w-64 border-r bg-muted/30 flex flex-col flex-shrink-0">
                {/* Sidebar Header */}
                <div className="p-4 border-b flex items-center gap-2">
                    <button
                        onClick={() => window.history.back()}
                        className="p-1 rounded-md hover:bg-accent hover:text-accent-foreground transition-colors"
                        title="Back"
                    >
                        <ChevronLeft className="h-5 w-5" />
                    </button>
                    <h2 className="text-lg font-semibold">Admin</h2>
                </div>

                {/* Navigation */}
                <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                    {navItems.map((item) => (
                        <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={cn(
                                "flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm text-left transition-colors",
                                activeTab === item.id
                                    ? "bg-primary/10 text-primary font-medium"
                                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                            )}
                        >
                            {item.icon}
                            <span>{item.label}</span>
                        </button>
                    ))}
                </nav>
            </aside>

            {/* Right Content Area */}
            <main className="flex-1 flex flex-col overflow-hidden">
                {renderContent()}
            </main>
        </div>
    );
}
