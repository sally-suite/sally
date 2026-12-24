import React, { useEffect, useRef } from 'react';
import docApi from '@api/doc';
import { TextCursorInput, X } from 'lucide-react';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { proxyImage } from 'chat-list/utils/img';
import { base64ToFile } from 'chat-list/utils';

interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const setFileList = useComposerStore((s) => s.setFileList);
    const fileList = useComposerStore((s) => s.fileList);
    const messages = useSessionStore((s) => s.messages);
    const lastText = useRef({ text: '' });
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);

    const selectedTextItem = dataContextItems?.find(item => item.type === 'selected_text');
    const textContent = selectedTextItem?.data ? String(selectedTextItem.data) : '';

    const unregist = useRef(null);
    const updateContext = async () => {
        const selectedText = await docApi.getSelectedText();
        if (lastText.current.text === selectedText) {
            return;
        }
        lastText.current.text = selectedText;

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
    async function init() {
        unregist.current = await docApi.registSelectEvent(async (text: string, type: 'text' | 'image' = 'text') => {
            if (type === 'text') {
                if (lastText.current.text === text) {
                    return;
                }
                lastText.current.text = text;
                if (text) {
                    mergeDataContextItems?.([{
                        type: 'selected_text',
                        data: text,
                        hint: 'The user selected this text in the page.'
                    }]);
                } else {
                    removeDataContextItemByType?.('selected_text');
                }
                onSelect?.(text as string);
            } else if (type === 'image') {
                const imageUrl = await proxyImage(text);
                const file = await base64ToFile(imageUrl, text);
                setFileList(fileList.concat([file]));
            }
        });

    }
    const onDeselect = () => {
        docApi.deselect();
        removeDataContextItemByType?.('selected_text');
    };
    useEffect(() => {
        init();
        return () => {
            if (unregist.current) {
                unregist.current();
            }
        };
    }, []);

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            updateContext();
        }
    }, [messages]);

    if (!selectedTextItem) {
        return null;
    }

    return (
        <div className='flex flex-row items-center h-6 mb-1 px-1 w-auto text-sm bg-white dark:bg-card border-b dark:border-border justify-start sm:w-auto  rounded-t-sm '>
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