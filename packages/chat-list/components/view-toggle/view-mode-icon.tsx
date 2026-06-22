import { GitFork, LayoutList } from "lucide-react"
import React from 'react'
import useChatState from "chat-list/hook/useChatState"

/**
 * 单图标视图模式切换组件
 * - 线性状态下显示树图标 (GitFork)，点击切换到树形视图
 * - 树状态下显示线性图标 (LayoutList)，点击切换到线性视图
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