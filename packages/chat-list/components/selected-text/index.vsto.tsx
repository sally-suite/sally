import React, { useEffect, useRef } from 'react';
import docApi from '@api/doc';
import { TextCursorInput, X } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import { base64ToFile, generateHashName } from 'chat-list/utils';
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { dataContextItems, mergeDataContextItems, removeDataContextItemByType, messages, fileList, setFileList } = useChatState();
    const lastText = useRef({ text: '' });

    const selectedTextItem = dataContextItems?.find(item => item.type === 'selected_text');
    const textContent = selectedTextItem?.data ? String(selectedTextItem.data) : '';

    const updateContext = async () => {
        console.log('focus')
        const selectedText = await docApi.getSelectedText();
        let data = '';
        if (selectedText?.trim()) {
            data += `${selectedText}`;
        }
        if (data) {
            mergeDataContextItems?.([{
                type: 'selected_text',
                data,
                hint: 'The user selected this text in the document.'
            }]);
        }
    };

    const onDeselect = async () => {
        await docApi.deselect();
        removeDataContextItemByType?.('selected_text');
    };

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            updateContext();
        }
    }, [messages]);

    useEffect(() => {
        document.addEventListener('mouseenter', updateContext);
        return () => {
            document.removeEventListener('mouseenter', updateContext);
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
            <span className='cursor-pointer' onClick={onDeselect}>
                <X height={16} width={16} className='text-gray-500 dark:text-muted-foreground' />
            </span>
        </div>
    );
}