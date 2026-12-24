import React, { useEffect, useRef, useState } from 'react';
import docApi from '@api/slide';
import { useTranslation } from 'react-i18next';
import { Presentation, TextCursorInput, X } from 'lucide-react';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import InputContext from '../../input-context';

let timer: any;
export default function index() {
    const { t } = useTranslation();
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const setDataContextItems = useComposerStore((s) => s.setDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);
    const messages = useSessionStore((s) => s.messages);
    const [slides, setSlides] = useState([]);
    const [text, setText] = useState('');
    const lastText = useRef({ text: '' });

    // const selectedTextItem = dataContextItems?.find(item => item.type === 'selected_text');

    const updateContext = async () => {
        const selectedText = await docApi.getSelectedText();
        let data = '';
        let type = 'selected_text';
        let slides: {
            id: string;
            num: number;
            texts: string[];
        }[] = [];

        if (selectedText) {
            type = 'selected_text';
        } else {
            type = 'selected_slide';
            const selectSlides = await docApi.getSelectedSlides();
            slides = selectSlides;
            setSlides(selectSlides);
        }
        if (!selectedText && (slides && slides.length == 0)) {
            data = '';
        } else {
            data = JSON.stringify({
                type,
                text: selectedText,
                slides
            });
        }
        if (lastText.current.text == data) {
            return;
        }
        lastText.current.text = data;
        setText(selectedText);
        if (data) {
            setDataContextItems?.([{
                type: 'selected_text',
                data,
                hint: 'The user selected this text/slide in the presentation.'
            }]);
        } else {
            removeDataContextItemByType?.('selected_text');
        }
    };
    const loopSelectedText = () => {
        timer = setTimeout(async () => {
            updateContext();
            await loopSelectedText();
        }, 2000);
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

    // if (!selectedTextItem) {
    //     return null;
    // }

    return (
        <InputContext />
    )

    // return (
    //     <div className='flex flex-row items-center h-6 mb-1 px-1 w-auto text-sm bg-white dark:bg-card border-b dark:border-border justify-start sm:w-auto  rounded-t-sm '>
    //         {
    //             text && (
    //                 <div className='flex-1 flex flex-row items-center overflow-hidden'>
    //                     <TextCursorInput height={14} width={14} className='text-gray-500 dark:text-muted-foreground' />
    //                     <div className='flex-1 ml-1 text-gray-500 dark:text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis'>
    //                         {text}
    //                         {!text && (t('doc.no_text_selected'))}
    //                     </div>
    //                     <span className='text-gray-500 dark:text-muted-foreground'>
    //                         [{text.length}]
    //                     </span>
    //                 </div>
    //             )
    //         }
    //         {
    //             !text && slides && slides.length > 0 && (
    //                 <div className='flex-1 flex flex-row items-center mr-1 overflow-hidden'>
    //                     <Presentation height={14} width={14} className='text-gray-500 dark:text-muted-foreground' />
    //                     <span className='flex-1 ml-1 text-gray-500 dark:text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis'>
    //                         [ {slides.map(p => p.num).join(', ')} ]
    //                     </span>
    //                 </div>
    //             )
    //         }
    //         <span className='cursor-pointer' onClick={onDeselect}>
    //             <X height={16} width={16} className='text-gray-500 dark:text-muted-foreground' />
    //         </span>
    //     </div>
    // );
}