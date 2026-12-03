import { GitFork, LayoutList } from "lucide-react"
import React from 'react'
import useChatState from "chat-list/hook/useChatState"

/**
 * Toggle linear/tree view (single icon)
 */
export function ViewModeIcon() {
    const { viewMode, setViewMode } = useChatState()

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