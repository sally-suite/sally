import React, { useEffect, useRef, useState } from 'react';
import docApi from '@api/doc';
import { useTranslation } from 'react-i18next';
import { TextCursor, TextCursorInput, Mail, X } from 'lucide-react'
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}
let timer: NodeJS.Timeout = null;

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { t } = useTranslation();
    const [text, setText] = useState('');
    const [type, setType] = useState('text');
    const unregist = useRef(null);
    const loopSelectedText = () => {
        timer = setTimeout(async () => {
            const text = await docApi.getSelectedText();
            setText(text)
            await loopSelectedText();
        }, 1000)
    }
    const onDeselect = async () => {
        await docApi.deselect();
        setText('');

    }
    function init() {
        docApi.registSelectEvent((text: string) => {
            setText(text);
            onSelect?.(text);
        })
        // if (timer) {
        //     clearTimeout(timer);
        // }
        // loopSelectedText();
    }
    async function registEvent() {
        unregist.current = await docApi.registSelectEvent((text: string, type: 'text' | 'email') => {
            setText(text);
            setType(type)
            onSelect?.(text);
        });

    }
    useEffect(() => {
        registEvent();
        return () => {
            if (unregist?.current) {
                unregist.current();
            }
        }
    }, [])

    if (!text) {
        return null;
    }

    return (
        // <div className='flex flex-row items-center text-sm p-1 text-gray-400 '>
        <div className='flex flex-row items-center h-6 mb-1 pl-1 pr-2 w-auto mx-1 text-sm bg-white border justify-start sm:w-auto rounded-sm '>
            {
                type == 'text' && <TextCursorInput height={14} width={14} className='text-gray-500' />
            }
            {
                type == 'email' && <Mail height={14} width={14} className='text-gray-500' />
            }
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