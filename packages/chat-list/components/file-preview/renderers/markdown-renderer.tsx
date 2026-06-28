import React from 'react';
import MarkDown from 'chat-list/components/markdown';
import type { PreviewFile } from '../types';

interface MarkdownRendererProps {
    file: PreviewFile;
}

/**
 * Markdown 文件预览渲染器
 * 使用 MarkDown 组件渲染 Markdown 内容
 */
const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ file }) => {
    if (!file.content) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400 dark:text-slate-500 text-sm">
                暂无内容
            </div>
        );
    }

    return (
        <div className="h-full overflow-auto p-2">
            <MarkDown className="h-full" copyContentBtn={false} >
                {file.content}
            </MarkDown>
        </div>
    );
};

export default MarkdownRenderer;