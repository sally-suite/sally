import React, { useMemo } from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import type { PreviewFile } from '../types';

interface CodeRendererProps {
    file: PreviewFile;
}

/**
 * 文件扩展名 → react-syntax-highlighter 语言标识的映射表
 */
const languageMap: Record<string, string> = {
    js: 'javascript',
    jsx: 'jsx',
    mjs: 'javascript',
    cjs: 'javascript',
    ts: 'typescript',
    tsx: 'tsx',
    css: 'css',
    scss: 'scss',
    less: 'less',
    html: 'html',
    htm: 'html',
    xml: 'xml',
    svg: 'xml',
    json: 'json',
    yaml: 'yaml',
    yml: 'yaml',
    toml: 'toml',
    md: 'markdown',
    markdown: 'markdown',
    py: 'python',
    java: 'java',
    c: 'c',
    cpp: 'cpp',
    h: 'c',
    hpp: 'cpp',
    cs: 'csharp',
    go: 'go',
    rs: 'rust',
    rb: 'ruby',
    php: 'php',
    swift: 'swift',
    kt: 'kotlin',
    scala: 'scala',
    sh: 'bash',
    bash: 'bash',
    zsh: 'bash',
    ps1: 'powershell',
    bat: 'batch',
    sql: 'sql',
    vue: 'markup',
    svelte: 'markup',
    gradle: 'groovy',
    cmake: 'cmake',
    makefile: 'makefile',
    ini: 'ini',
    cfg: 'ini',
    conf: 'ini',
};

/**
 * 根据文件名推断语言标识
 */
const getLanguage = (fileName: string): string => {
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    return languageMap[ext] || 'text';
};

/**
 * 代码文件预览渲染器
 * 使用 react-syntax-highlighter (Prism) 进行语法高亮
 */
const CodeRenderer: React.FC<CodeRendererProps> = ({ file }) => {
    const language = useMemo(() => getLanguage(file.name), [file.name]);

    // 根据当前主题选择样式
    const isDark = useMemo(() => {
        if (typeof document !== 'undefined') {
            return document.documentElement.classList.contains('dark');
        }
        return true;
    }, []);

    if (!file.content) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400 dark:text-muted-foreground text-sm">
                No content
            </div>
        );
    }

    return (
        <div className="h-full overflow-auto p-4 dark:bg-[#1e1e1e] bg-[#f3f4f6] ">
            <SyntaxHighlighter
                language={language}
                style={isDark ? oneDark : oneLight}
                showLineNumbers
                wrapLines
                className="rounded-lg shadow-lg"
                customStyle={{
                    margin: 0,
                    padding: '16px',
                    minHeight: '100%',
                    fontSize: '0.8125rem', /* 13px @ 16px 根字号；随 html.mobile-scale 等比缩放 */
                    lineHeight: '1.6',
                    borderRadius: 0,
                    background: isDark ? 'rgb(40, 44, 52)' : '#ffffff',
                }}
                codeTagProps={{
                    style: {
                        fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'SF Mono', 'Menlo', 'Consolas', monospace",
                    },
                }}
            >
                {file.content}
            </SyntaxHighlighter>
        </div>
    );
};

export default CodeRenderer;
export { languageMap, getLanguage };