import React, { useState, useEffect } from 'react';
import { FileOutput, Quote } from 'lucide-react';
import CopyButton from 'chat-list/components/copy-button'
import useChatState from 'chat-list/hook/useChatState';
import docApi from '@api/doc';
import { buildHtml, removeMentions } from 'chat-list/utils';
const TextSelectionToolbar = () => {
    const [showToolbar, setShowToolbar] = useState(false);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [selectedText, setSelectedText] = useState('');
    const { setDataContext, platform, docType } = useChatState();
    useEffect(() => {
        const handleMouseUp = (e) => {
            const selection = window.getSelection();
            const text = selection.toString().trim();

            if (text) {
                const range = selection.getRangeAt(0);
                const rect = range.getBoundingClientRect();

                setPosition({
                    x: e.clientX,
                    y: window.scrollY + rect.top - 50 // 在选中文本上方显示
                });
                setSelectedText(text);
                setShowToolbar(true);
            }

        };

        const handleMouseDown = (e) => {
            // 点击toolbar以外的区域时隐藏toolbar
            if (!e.target.closest('.selection-toolbar')) {
                setShowToolbar(false);
            }
        };

        document.addEventListener('mouseup', handleMouseUp);
        document.addEventListener('mousedown', handleMouseDown);

        return () => {
            document.removeEventListener('mouseup', handleMouseUp);
            document.removeEventListener('mousedown', handleMouseDown);
        };
    }, []);

    const onCopy = () => {
        setShowToolbar(false);
    }

    const onInsert = async () => {
        const content = selectedText;
        const result = removeMentions(content)
        const html = await buildHtml(result)
        await docApi.insertText(html, {
            type: 'html'
        });
        setShowToolbar(false);
    };

    const onQuote = () => {
        setDataContext(selectedText)
        setShowToolbar(false);
    };

    return (
        <div
            className={`selection-toolbar fixed z-50 bg-white shadow-lg border rounded-full px-0 py-0 ${showToolbar ? 'block' : 'hidden'
                }`}
            style={{
                left: `${position.x}px`,
                top: `${position.y}px`,
                transform: 'translateX(-50%)',
            }}
        >
            <div className="flex gap-2">
                <div className="p-2 hover:bg-gray-100 rounded-full transition-colors cursor-pointer">
                    <CopyButton height={16} width={16} content={selectedText} onCopy={onCopy} />
                </div>
                <div className="p-2 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
                    onClick={onInsert}
                >
                    <FileOutput className="w-4 h-4" />
                </div>
                <button
                    onClick={onQuote}
                    className="p-2 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
                >
                    <Quote className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
};

export default TextSelectionToolbar;