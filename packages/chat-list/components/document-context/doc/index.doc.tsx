import React, { useEffect, useRef, useState } from 'react';
import docApi from '@api/doc';
import { Loader2, RefreshCw, TextCursorInput, X } from 'lucide-react';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import Loading from '../../loading';
import { cn } from 'chat-list/lib/utils';
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}
let timer: any;
export default function index(props: ISelectedTextProps) {
    const lastText = useRef({ text: '' });
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);
    const messages = useSessionStore((s) => s.messages);
    const [loading, setLoading] = useState(false);

    const selectedTextItem = dataContextItems?.find(item => item.type === 'selected_text');
    const textContent = selectedTextItem?.data ? String(selectedTextItem.data) : '';

    const updateContext = async () => {
        setLoading(true)
        const selectedText = await docApi.getSelectedText();
        if (lastText.current.text === selectedText) {
            setLoading(false);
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
        setLoading(false);
    };
    const loopSelectedText = () => {
        timer = setTimeout(async () => {
            updateContext();
            await loopSelectedText();
        }, 1000);

        return timer;
    };
    const onDeselect = async () => {
        removeDataContextItemByType?.('selected_text');
    };

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            updateContext();
        }
    }, [messages]);

    useEffect(() => {
        window.addEventListener('focus', updateContext);
        return () => {
            window.removeEventListener('focus', updateContext);
        };
    }, []);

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
            <span className={cn(
                'border-none cursor-pointer mx-1',
                loading ? " text-gray-300 dark:text-muted-foreground" : "dark:text-muted-foreground"
            )}
                onClick={() => {
                    lastText.current.text = '';
                    updateContext()
                }}
            >
                <RefreshCw className={cn(
                    'h-4 w-4',
                    loading ? "rotate" : ""
                )} />
            </span>
            <span className='cursor-pointer' onClick={onDeselect}>
                <X height={16} width={16} className='text-gray-500 dark:text-muted-foreground' />
            </span>
        </div>
    );
}