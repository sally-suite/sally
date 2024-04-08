import React, { useEffect, useState } from 'react'
import docApi from '@api/doc'
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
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
        return null;
    }

    return (
        <div className='text-sm p-1 overflow-hidden text-gray-400 text-ellipsis whitespace-nowrap'>
            {text}
        </div>
    )
}
