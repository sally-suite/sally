import React, { useEffect, useRef } from 'react';
import docApi from '@api/email';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { htmlToText } from 'chat-list/utils';
import InputContext from '../../input-context';

export default function index() {
    const lastText = useRef({ text: '' });
    const setDataContextItems = useComposerStore((s) => s.setDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);
    const messages = useSessionStore((s) => s.messages);
    const plugin = useAgentStore((s) => s.plugin);

    const updateContext = async () => {
        const selectedText = await docApi.getSelectedText();
        if (lastText.current.text === selectedText) {
            return;
        }
        lastText.current.text = selectedText;

        const data = htmlToText(selectedText);
        if (data) {
            setDataContextItems?.([{
                type: plugin?.action == 'email' ? 'selected_text' : 'email',
                data,
                hint: 'The user selected this text in the email.'
            }]);
        } else {
            removeDataContextItemByType?.('selected_text');
        }
    };

    useEffect(() => {
        window.addEventListener('focus', updateContext);
        return () => {
            window.removeEventListener('focus', updateContext);
        };
    }, []);

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            updateContext();
        }
    }, [messages]);

    // if (!selectedTextItem) {
    //     return null;
    // }
    return (
        <InputContext />
    )
    // return (
    //     <div className='flex flex-row items-center h-6 mb-1 px-1 w-auto text-sm bg-white dark:bg-card border-b dark:border-border justify-start sm:w-auto  rounded-t-sm '>
    //         {
    //             type == 'text' && <TextCursorInput height={14} width={14} className='text-gray-500 dark:text-muted-foreground' />
    //         }
    //         {
    //             type == 'email' && <Mail height={14} width={14} className='text-gray-500 dark:text-muted-foreground' />
    //         }
    //         <div className='flex-1 ml-1 text-gray-500 dark:text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis'>
    //             {textContent}
    //         </div>
    //         <span className='text-gray-500 dark:text-muted-foreground'>
    //             [{textContent.length}]
    //         </span>
    //         <span className='cursor-pointer' onClick={onDeselect}>
    //             <X height={16} width={16} className='text-gray-500 dark:text-muted-foreground' />
    //         </span>
    //     </div>
    // );
}