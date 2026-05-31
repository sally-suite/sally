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
    const [expand, setExpand] = useState(true);
    const [isGenerating, setIsGenerating] = useState(true);
    const [prevContent, setPrevContent] = useState(script);
    const codeBodyRef = useRef<HTMLDivElement | null>(null);
    const isGeneratingRef = useRef(isGenerating);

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
                codeBodyRef.current?.scrollTo({ top: 0, behavior: 'auto' });
            }
        } else {
            const timer = setTimeout(() => {
                setIsGenerating(false);
            }, 2000);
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
            <pre className='p-1 rounded bg-[#f6f8fa] border border-gray-200 overflow-hidden'>
                <CodeHeader
                    language={language}
                    expand={expand}
                    isGenerating={isGenerating}
                    onToggle={() => setExpand(!expand)}
                    isExecutable={isExecutable}
                    rendererProps={rendererProps}
                />

                <div
                    ref={codeBodyRef}
                    className='transition-all bg-white overflow-auto'
                    style={{
                        maxHeight: expand ? 'none' : '0',
                        overflowY: expand ? 'visible' : 'hidden',
                    }}
                >
                    <code>{children[0].props.children}</code>
                </div>
            </pre>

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
        <div className='flex flex-row justify-between hover:bg-gray-50 transition-colors duration-200'>
            <div className='flex flex-row items-center flex-1 cursor-pointer' onClick={onToggle}>
                <span className='h-5 w-5 border border-slate-200 rounded-[4px] flex justify-center items-center'>
                    <ChevronUp className={cn('text-[#1f2937] transition-transform', expand ? 'rotate-180' : '')} />
                </span>
                <span className='text-[#1f2937] ml-1'>{language || 'code'}</span>
            </div>

            {/* Compact toolbar for top bar */}
            <div className='flex flex-row'>
                {isExecutable && <ExecutableToolbar {...rendererProps} compact={true} />}
                <IconButton
                    onClick={handleCopy}
                    className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-[#1f2937]'
                    icon={copyOk ? Check : Copy}
                />
                {docType !== 'chat' && (
                    <IconButton
                        onClick={handleInsert}
                        className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-[#1f2937]'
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
        <div className='bg-[#f6f8fa] p-2 rounded relative group'>
            <code>{script}</code>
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
