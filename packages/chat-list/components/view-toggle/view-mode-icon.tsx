import { GitFork, LayoutList } from "lucide-react"
import React from 'react'
import { useSessionStore } from 'chat-list/store/chat-core/session-store';

/**
 * Toggle linear/tree view (single icon)
 */
export function ViewModeIcon() {
    const viewMode = useSessionStore((s) => s.viewMode);
    const setViewMode = useSessionStore((s) => s.setViewMode);

    return (
        <div className="flex items-center gap-0">
            {
                viewMode === 'tree' && (
                    <LayoutList
                        height={18}
                        width={18}
                        onClick={() => setViewMode?.('linear')}
                        className="transition-all duration-300 hover:scale-110 cursor-pointer"
                    />
                )
            }
            {
                viewMode !== 'tree' && (
                    <GitFork
                        height={18}
                        width={18}
                        onClick={() => setViewMode?.('tree')}
                        className="transition-all duration-300 hover:scale-110 cursor-pointer"
                    />
                )
            }
        </div>
    )
}