import React from 'react'
import IconButton from '../icon-button';
import { FileOutput } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import sheetApi from '@api/sheet';
// import docApi from '@api/doc';

export default function Image(props: any) {
    const chatState = useChatState();

    const onInsertCell = async () => {
        if (chatState.docType === 'sheet') {
            await sheetApi.insertImage(props.src, 600, 400)
        } else {
            // await docApi.insertImage(props.src)
        }
    };
    if (chatState.docType === 'doc') {
        return <img className='rounded' {...props} />
    }
    return (
        <div>
            <img className='rounded' {...props} />
            <IconButton
                title={`Insert image to ${chatState.docType === 'sheet' ? " Sheet" : "Doc"}`}
                onClick={onInsertCell}
                icon={FileOutput}
                className=' w-auto ml-0 px-1 py-3 '
            >
                Insert
            </IconButton>
        </div>
    )
}
