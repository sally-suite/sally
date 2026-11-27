import React from 'react';
import type { PreviewFile } from '../types';

interface RawContentRendererProps {
    file: PreviewFile;
}

/**
 * 原始文件内容渲染器
 * 使用 <pre> 标签展示文件的原始文本内容
 */
const RawContentRenderer: React.FC<RawContentRendererProps> = ({ file }) => {
    if (!file.content) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400 dark:text-muted-foreground text-sm">
                No content
            </div>
        );
    }

    return (
        <div className="h-full overflow-auto p-4 dark:bg-[#1e1e1e] bg-[#f3f4f6] ">
            <pre className="p-4 text-sm text-gray-800 dark:text-foreground whitespace-pre-wrap break-words font-mono leading-relaxed bg-white dark:bg-[#1e1e1e] shadow-lg">
                {file.content}
            </pre>
        </div>
    );
};

export default RawContentRenderer;