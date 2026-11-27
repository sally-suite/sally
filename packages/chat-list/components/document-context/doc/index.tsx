import React, { useEffect, useRef } from 'react';
import docApi from '@api/doc';
import { TextCursorInput, X } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';

let timer: NodeJS.Timeout = null;

/**
 * 通用（轮询）选区实现：原 selected-text/index.tsx 的内容原样迁移到此处，
 * index.tsx 仅做 re-export，保证所有按扩展名静态解析的构建行为不变。
 * 提取出来是为了让 index.chat.tsx 分发器可以安全引用（避免 './index' 自解析）。
 */
export default function GenericSelectedText() {
    const lastText = useRef({ text: '' });
    const { dataContextItems, mergeDataContextItems, removeDataContextItemByType } = useChatState();

    const selectedTextItem = dataContextItems?.find(item => item.type === 'selected_text');
    const textContent = selectedTextItem?.data ? String(selectedTextItem.data) : '';

    const updateContext = async () => {
        const selectedText = await docApi.getSelectedText();
        let data = '';
        if (selectedText) {
            data += `${selectedText}`;
        }
        if (data) {
            mergeDataContextItems?.([{
                type: 'selected_text',
                data,
                hint: 'The user selected this text in the page.'
            }]);
        } else {
            removeDataContextItemByType?.('selected_text');
        }
    };
    const loopSelectedText = () => {
        timer = setTimeout(async () => {
            const text = await docApi.getSelectedText();
            if (lastText.current.text === text) {
                return;
            }

            lastText.current.text = text;
            updateContext();
            await loopSelectedText();
        }, 1000);
    };
    const onDeselect = async () => {
        await docApi.deselect();
        removeDataContextItemByType?.('selected_text');
    };
    function init() {
        loopSelectedText();
    }
    useEffect(() => {
        init();
        return () => {
            if (timer) {
                clearTimeout(timer);
            }
        };
    }, []);

    if (!selectedTextItem) {
        return null;
    }

    return (
        <div className='flex flex-row items-center h-6 mb-1 pl-1 pr-2 w-auto mx-1 text-sm bg-white dark:bg-card border dark:border-border justify-start sm:w-auto rounded-sm '>
            <TextCursorInput height={14} width={14} className='text-gray-500 dark:text-muted-foreground' />
            <div className='flex-1 ml-1 text-gray-500 dark:text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis'>
                {textContent}
            </div>
            <span className='text-gray-500 dark:text-muted-foreground'>
                [{textContent.length}]
            </span>
            <span className='cursor-pointer' onClick={onDeselect}>
                <X height={16} width={16} className='text-gray-500 dark:text-muted-foreground' />
            </span>
        </div>
    );
}
