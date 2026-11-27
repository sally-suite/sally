/**
 * wiki-page-viewer.tsx — Wiki 页面阅读器
 *
 * 渲染 Markdown 内容，支持 [[内部链接]] 点击导航。
 */

import React from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';

interface IWikiPageViewerProps {
    title: string;
    content: string;
    onBack: () => void;
    onNavigate: (pagePath: string) => void;
}

/**
 * 将 wiki 格式的 [[页面名]] 转换为可点击的链接。
 * 页面名可能包含路径，如 [[entities/AuthService]]。
 */
function renderWikiMarkdown(
    content: string,
    onNavigate: (pagePath: string) => void,
): React.ReactNode {
    // 分割内容为段落
    const paragraphs = content.split('\n\n');
    const elements: React.ReactNode[] = [];

    for (let i = 0; i < paragraphs.length; i++) {
        const para = paragraphs[i];

        // 处理标题行
        if (para.startsWith('# ')) {
            const text = para.slice(2);
            elements.push(
                <h1 key={i} className="text-base font-bold text-gray-800 dark:text-foreground mt-0 mb-3">
                    {renderInline(text, onNavigate)}
                </h1>
            );
            continue;
        }
        if (para.startsWith('## ')) {
            const text = para.slice(3);
            elements.push(
                <h2 key={i} className="text-sm font-semibold text-gray-700 dark:text-foreground mt-4 mb-2 pb-1 border-b dark:border-border">
                    {renderInline(text, onNavigate)}
                </h2>
            );
            continue;
        }
        if (para.startsWith('### ')) {
            const text = para.slice(4);
            elements.push(
                <h3 key={i} className="text-xs font-semibold text-gray-700 dark:text-muted-foreground mt-3 mb-1">
                    {renderInline(text, onNavigate)}
                </h3>
            );
            continue;
        }

        // 处理表格（以 | 开头的行）
        const lines = para.split('\n');
        const isTable = lines.every((l) => l.trim().startsWith('|') && l.trim().endsWith('|'));
        if (isTable && lines.length > 1) {
            elements.push(
                <div key={i} className="overflow-x-auto my-2">
                    <table className="w-full text-xs border-collapse">
                        <tbody>
                            {lines.map((line, li) => (
                                <tr key={li} className={li === 1 && line.includes('---') ? '' : 'border-b dark:border-border'}>
                                    {line.split('|').filter(Boolean).map((cell, ci) => {
                                        const isHeader = li === 0;
                                        const Tag = isHeader ? 'th' : 'td';
                                        return (
                                            <Tag
                                                key={ci}
                                                className={`px-2 py-1 text-left ${isHeader ? 'font-semibold text-gray-700 dark:text-foreground bg-gray-50 dark:bg-card' : 'text-gray-600 dark:text-muted-foreground'}`}
                                            >
                                                {renderInline(cell.trim(), onNavigate)}
                                            </Tag>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );
            continue;
        }

        // 处理列表项（以 - 或 * 开头的行）
        if (lines.every((l) => /^[-*]\s/.test(l.trim()))) {
            elements.push(
                <ul key={i} className="list-disc pl-5 my-1 space-y-0.5">
                    {lines.map((line, li) => (
                        <li key={li} className="text-xs text-gray-600 dark:text-muted-foreground">
                            {renderInline(line.replace(/^[-*]\s+/, ''), onNavigate)}
                        </li>
                    ))}
                </ul>
            );
            continue;
        }

        // 处理代码块（以 ``` 开头）
        if (para.startsWith('```')) {
            const endIdx = paragraphs.indexOf('```', i + 1);
            const codeContent = endIdx > i
                ? paragraphs.slice(i + 1, endIdx).join('\n\n')
                : para.slice(3);
            elements.push(
                <pre key={i} className="bg-gray-100 dark:bg-card rounded-md p-3 my-2 overflow-x-auto">
                    <code className="text-[11px] text-gray-700 dark:text-foreground whitespace-pre-wrap">
                        {codeContent}
                    </code>
                </pre>
            );
            if (endIdx > i) {
                i = endIdx;
            }
            continue;
        }

        // 处理 blockquote（以 > 开头）
        if (para.startsWith('> ')) {
            elements.push(
                <blockquote key={i} className="border-l-2 border-gray-300 dark:border-border pl-3 my-2 text-xs text-gray-500 dark:text-muted-foreground italic">
                    {renderInline(para.slice(2), onNavigate)}
                </blockquote>
            );
            continue;
        }

        // 普通段落
        if (para.trim()) {
            elements.push(
                <p key={i} className="text-xs text-gray-600 dark:text-muted-foreground my-1.5 leading-relaxed">
                    {renderInline(para, onNavigate)}
                </p>
            );
        }
    }

    return <div className="space-y-0">{elements}</div>;
}

/**
 * 渲染行内元素：**粗体**、`代码`、[[内部链接]]
 */
function renderInline(
    text: string,
    onNavigate: (pagePath: string) => void,
): React.ReactNode {
    const parts: React.ReactNode[] = [];
    // 正则：匹配 `[[页面名]]`、**粗体**、`代码`、普通文字
    const regex = /(\[\[(.+?)\]\])|(\*\*(.+?)\*\*)|(`(.+?)`)/g;

    let lastIdx = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
        // 前置普通文本
        if (match.index > lastIdx) {
            parts.push(text.slice(lastIdx, match.index));
        }

        if (match[1]) {
            // [[内部链接]]
            const pageName = match[2];
            const pagePath = pageName.endsWith('.md') ? pageName : `${pageName}.md`;
            parts.push(
                <button
                    key={match.index}
                    onClick={() => onNavigate(pagePath)}
                    className="inline-flex items-center gap-0.5 text-primary hover:underline font-medium"
                >
                    {pageName}
                    <ExternalLink className="h-2.5 w-2.5 opacity-50" />
                </button>,
            );
        } else if (match[3]) {
            // **粗体**
            parts.push(<strong key={match.index}>{match[4]}</strong>);
        } else if (match[5]) {
            // `代码`
            parts.push(
                <code key={match.index} className="bg-gray-100 dark:bg-card px-1 py-0.5 rounded text-[11px] text-pink-600 dark:text-pink-400">
                    {match[6]}
                </code>,
            );
        }

        lastIdx = match.index + match[0].length;
    }

    // 剩余文本
    if (lastIdx < text.length) {
        parts.push(text.slice(lastIdx));
    }

    return parts.length > 0 ? <>{parts}</> : text;
}

export default function WikiPageViewer(props: IWikiPageViewerProps) {
    const { title, content, onBack, onNavigate } = props;

    return (
        <div className="flex flex-col h-full dark:bg-card">
            {/* Header */}
            <div className="flex items-center gap-2 px-3 py-2 border-b dark:border-border shrink-0">
                <button
                    onClick={onBack}
                    className="p-1 rounded-md text-gray-400 dark:text-muted-foreground hover:text-primary hover:bg-gray-100 dark:hover:bg-accent transition-colors"
                    title="返回目录"
                >
                    <ArrowLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-semibold text-gray-700 dark:text-foreground truncate">
                    {title}
                </span>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-3 py-3">
                <div className="max-w-full">
                    {renderWikiMarkdown(content, onNavigate)}
                </div>
            </div>
        </div>
    );
}