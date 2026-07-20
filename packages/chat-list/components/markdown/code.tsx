import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronUp, Copy, FileOutput } from 'lucide-react';
import IconButton from 'chat-list/components/icon-button';
import { cn } from 'chat-list/lib/utils';
import useChatState from 'chat-list/hook/useChatState';
import { registry } from './code-renderers/renderer-registry';
import { CodeRendererProps } from './code-renderers/base-renderer';
import { BaseToolbar } from './code-toolbars';
import { ExecutableToolbar } from './code-toolbars';
import { useCodeActions } from './hooks';

/**
 * Main Code component for rendering code blocks in Markdown
 * Uses a registry-based system to delegate rendering to specialized renderers
 */
export const Code = (props: any) => {
    const { children } = props;
    const codeProps = children[0].props;
    const script: string = codeProps.children[0];

    // Extract language from className
    const language = useMemo(() => {
        const codeClass = codeProps.className;
        const match = /language-(\w+)/.exec(codeClass || '');
        const lng = match ? match[1] : '';
        return lng;
    }, [codeProps.className]);

    const { docType, appendMsg, status, setPreview, sendMsg } = useChatState();
    const [expand, setExpand] = useState(false);
    const [isGenerating, setIsGenerating] = useState(true);
    const [prevContent, setPrevContent] = useState(script);
    const codeBodyRef = useRef<HTMLPreElement | null>(null);
    const isGeneratingRef = useRef(isGenerating);
    const MAX_HEIGHT = 100;

    // Get specialized renderer if available
    const renderer = registry.getRenderer(language);

    // Check if this is executable code
    const isExecutable = language === 'javascript' || language === 'python' || language === 'csharp' || language === 'vba';

    // Track generation state
    useEffect(() => {
        if (script !== prevContent) {
            const wasGenerating = isGeneratingRef.current;
            setIsGenerating(true);
            setPrevContent(script);
            if (!wasGenerating) {
                setExpand(true);
            }
        } else {
            const timer = setTimeout(() => {
                setIsGenerating(false);
            }, 500);
            return () => clearTimeout(timer);
        }
    }, [script, prevContent]);

    useEffect(() => {
        isGeneratingRef.current = isGenerating;
    }, [isGenerating]);

    // Special case for bash/shell/excel with multiple lines
    if (['bash', 'shell', 'sh', 'excel'].includes(language)) {
        // 去除首尾的换行
        const cleanScript = script.replace(/^\s+|\s+$/g, '');
        // 判断是否包含换行
        if (cleanScript.indexOf('\n') === -1) {
            return <SimpleBashCodeBlock script={cleanScript} language={language} />;
        }
    }

    const rendererProps: CodeRendererProps = {
        script,
        language,
        docType,
        isGenerating,
        expand,
        status,
        appendMsg,
        setPreview,
        sendMsg,
    };

    return (
        <div className="relative py-2 rounded" style={{ width: 'auto' }}>
            <div className='p-1 rounded bg-[#f6f8fa] dark:bg-slate-950 border border-gray-200 dark:border-slate-700'>
                <CodeHeader
                    language={language}
                    expand={expand}
                    isGenerating={isGenerating}
                    onToggle={() => setExpand(!expand)}
                    isExecutable={isExecutable}
                    rendererProps={rendererProps}
                />

                <div className={cn('relative overflow-y-hidden', !expand && 'dark:bg-black')} style={{ maxHeight: expand ? 'none' : MAX_HEIGHT, backgroundColor: expand ? undefined : 'transparent' }}>
                    <pre
                        ref={codeBodyRef}
                        className='bg-[#f6f8fa] dark:bg-slate-950 m-0 pt-1'
                        style={{
                            position: expand ? 'static' : 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            maxHeight: expand ? 'none' : 'none',
                            overflow: expand ? 'visible' : 'auto',
                        }}
                        onClick={() => !expand && setExpand(true)}
                    >
                        <code>{children[0].props.children}</code>
                    </pre>
                    {/* 占位元素，确保容器高度 */}
                    {!expand && (
                        <div style={{ visibility: 'hidden' }}>
                            <pre>{children[0].props.children}</pre>
                        </div>
                    )}
                </div>
            </div>

            {expand && (
                <div className='flex flex-row mt-1'>
                    {isExecutable && <ExecutableToolbar {...rendererProps} compact={false} />}
                    <BaseToolbar script={script} language={language || 'code'} compact={false} />
                </div>
            )}

            {/* Render special content if renderer exists */}
            <div className={cn('transition-opacity', isGenerating ? 'opacity-0 pointer-events-none h-0 overflow-hidden' : 'opacity-100')}>
                {renderer && renderer.renderContent(rendererProps)}
            </div>
        </div>
    );
};

/**
 * Code header with language label and action buttons
 */
const CodeHeader: React.FC<{
    language: string;
    expand: boolean;
    isGenerating: boolean;
    onToggle: () => void;
    isExecutable: boolean;
    rendererProps: CodeRendererProps;
}> = ({ language, expand, onToggle, isExecutable, rendererProps }) => {
    const { copyOk, handleCopy, handleInsert, docType } = useCodeActions(
        rendererProps.script,
        language
    );

    return (
        <div className='flex flex-row justify-between hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors duration-200'>
            <div className='flex flex-row items-center flex-1 cursor-pointer' onClick={onToggle}>
                <span className='h-5 w-5 border border-slate-200 dark:border-slate-600 rounded-[4px] flex justify-center items-center'>
                    <ChevronUp className={cn('text-[#1f2937] dark:text-slate-300 transition-transform', expand ? 'rotate-180' : '')} />
                </span>
                <span className='text-[#1f2937] dark:text-slate-300 ml-1'>{language || 'code'}</span>
            </div>

            {/* Compact toolbar for top bar */}
            <div className='flex flex-row'>
                {isExecutable && <ExecutableToolbar {...rendererProps} compact={true} />}
                <IconButton
                    onClick={handleCopy}
                    className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-[#1f2937] dark:text-slate-300'
                    icon={copyOk ? Check : Copy}
                />
                {docType !== 'chat' && (
                    <IconButton
                        onClick={handleInsert}
                        className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-[#1f2937] dark:text-slate-300'
                        icon={FileOutput}
                    />
                )}
            </div>
        </div>
    );
};

/**
 * Simple code block for bash/shell commands
 */
const SimpleBashCodeBlock: React.FC<{ script: string; language: string }> = ({ script, language }) => {
    const { copyOk, handleCopy, handleInsert, docType } = useCodeActions(script, language);

    return (
        <div className='bg-[#f6f8fa] dark:bg-slate-950 p-2 rounded relative group'>
            <code className='dark:text-slate-300'>{script}</code>
            <div className='absolute top-1 right-1 group-hover:opacity-100 opacity-0 transition-all'>
                <div className='flex flex-row'>
                    <IconButton
                        onClick={handleCopy}
                        className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-[#1f2937]'
                        icon={copyOk ? Check : Copy}
                    />
                    {docType !== 'chat' && (
                        <IconButton
                            onClick={handleInsert}
                            className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent'
                            icon={FileOutput}
                        />
                    )}
                </div>
            </div>
        </div>
    );
};

export default Code;
