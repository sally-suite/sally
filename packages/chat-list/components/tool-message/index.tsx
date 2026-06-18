import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import ReactMarkdown from 'chat-list/components/markdown';

interface IToolMessageProps {
    status: 'running' | 'success' | 'failed';
    content: string;
}

const TypingText = ({ text }: { text: string }) => {
    const [displayedText, setDisplayedText] = useState('');

    useEffect(() => {
        let index = 0;
        setDisplayedText('');
        const timer = setInterval(() => {
            if (index <= text.length) {
                setDisplayedText(text.slice(0, index));
                index++;
            } else {
                clearInterval(timer);
            }
        }, 30);
        return () => clearInterval(timer);
    }, [text]);

    return <span>{displayedText}</span>;
};

export default function ToolMessage(props: IToolMessageProps) {
    const { status, content } = props;

    const renderContent = () => {
        if (status === 'running') {
            return <TypingText text={content} />;
        }
        // success or failed: render markdown
        return (
            <ReactMarkdown
                copyContentBtn={false}
                className="text-sm"
                showTableMenu={false}
            >
                {content}
            </ReactMarkdown>
        );
    };

    return (
        <div className='flex flex-row items-top p-3 transition-all duration-300 ease-in-out'>
            <span className='w-5 h-5 my-1 shrink-0 flex items-center justify-center'>
                {
                    status === 'running' && (
                        <Loader2 height={18} width={18} className='animate-spin text-gray-400' />
                    )
                }
                {
                    status === 'success' && (
                        <CheckCircle2 height={18} width={18} className="text-emerald-500 animate-in fade-in zoom-in duration-300" />
                    )
                }
                {
                    status === 'failed' && (
                        <AlertCircle height={18} width={18} className="text-rose-500 animate-in fade-in zoom-in duration-300" />
                    )
                }
            </span>
            <span className='ml-2 mt-1 text-sm font-medium text-gray-600 dark:text-gray-300'>
                {renderContent()}
            </span>
        </div>
    );
}
