import React, { useEffect, useRef, useState } from 'react';
import docApi from '@api/doc';
import { useTranslation } from 'react-i18next';
import { TextCursorInput, X } from 'lucide-react'
import useChatState from 'chat-list/hook/useChatState';
import { addBlockQuote } from 'chat-list/utils';
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}
let timer: NodeJS.Timeout = null;
export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { t } = useTranslation();
    const lastText = useRef({ text: '' });
    const { setDataContext, dataContext } = useChatState();
    const [text, setText] = useState('');

    const updateContext = async () => {
        const selectedText = await docApi.getSelectedText();
        let data = '';
        if (selectedText) {
            data += `${selectedText}\n\n`;
        }
        setText(selectedText);
        setDataContext(data);
    }
    const loopSelectedText = () => {
        timer = setTimeout(async () => {
            const text = await docApi.getSelectedText();
            if (lastText.current.text === text) {
                return;
            }

            lastText.current.text = text;
            updateContext();
            await loopSelectedText();
        }, 1000)
    }
    const onDeselect = async () => {
        await docApi.deselect();
        setDataContext('');
    }
    function init() {
        // docApi.registSelectEvent((text: string) => {
        //     setText(text);
        //     onSelect?.(text);
        // })
        // if (timer) {
        //     clearTimeout(timer);
        // }
        loopSelectedText();
    }
    useEffect(() => {
        init()
        return () => {
            if (timer) {
                clearTimeout(timer);
            }
        }
    }, [])

    if (!dataContext) {
        return null;
    }

    return (
        // <div className='flex flex-row items-center text-sm p-1 text-gray-400 '>
        <div className='flex flex-row items-center h-6 mb-1 px-1 w-auto text-sm bg-white border-b justify-start sm:w-auto  rounded-t-sm '>
            <TextCursorInput height={14} width={14} className='text-gray-500' />
            <div className='flex-1 ml-1 text-gray-500 whitespace-nowrap overflow-hidden text-ellipsis'>
                {text}
            </div>
            <span className='text-gray-500'>
                [{text.length}]
            </span>
            <span className='cursor-pointer' onClick={onDeselect}>
                <X height={16} width={16} className='text-gray-500' />
            </span>
        </div>
    )
}
