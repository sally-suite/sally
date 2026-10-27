import React, { useEffect, useRef } from 'react';
import docApi from '@api/email';
import useChatState from 'chat-list/hook/useChatState';
import { htmlToText } from 'chat-list/utils';
import InputContext from '../../input-context';

export default function index() {
    const lastText = useRef({ text: '' });
    const { setDataContextItems, removeDataContextItemByType, messages, plugin } = useChatState();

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
    //     <div className='flex flex-row items-center h-6 mb-1 px-1 w-auto text-sm bg-white dark:bg-black border-b dark:border-slate-700 justify-start sm:w-auto  rounded-t-sm '>
    //         {
    //             type == 'text' && <TextCursorInput height={14} width={14} className='text-gray-500 dark:text-slate-400' />
    //         }
    //         {
    //             type == 'email' && <Mail height={14} width={14} className='text-gray-500 dark:text-slate-400' />
    //         }
    //         <div className='flex-1 ml-1 text-gray-500 dark:text-slate-400 whitespace-nowrap overflow-hidden text-ellipsis'>
    //             {textContent}
    //         </div>
    //         <span className='text-gray-500 dark:text-slate-400'>
    //             [{textContent.length}]
    //         </span>
    //         <span className='cursor-pointer' onClick={onDeselect}>
    //             <X height={16} width={16} className='text-gray-500 dark:text-slate-400' />
    //         </span>
    //     </div>
    // );
}