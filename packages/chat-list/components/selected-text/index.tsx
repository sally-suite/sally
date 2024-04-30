import React, { useEffect, useState } from 'react';
import docApi from '@api/doc';
import { useTranslation } from 'react-i18next';

interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { t } = useTranslation();
    const [text, setText] = useState('');
    function init() {
        docApi.registSelectEvent((text: string) => {
            setText(text);
            onSelect?.(text);
        })
    }
    useEffect(() => {
        init()
    }, [])
    if (!text) {
        return (
            <div className='text-sm p-1 overflow-hidden text-gray-400 text-ellipsis whitespace-nowrap'>
                {t('doc.no_text_selected')}
            </div>
        )
    }

    return (
        <div className='flex flex-row items-center text-sm p-1 text-gray-400 '>
            <span className='flex-1 overflow-hidden text-ellipsis whitespace-nowrap'>
                {text}
            </span>
            <span>
                [{text.length}]
            </span>
        </div>
    )
}
