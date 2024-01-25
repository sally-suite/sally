import React from 'react'
import IconButton from '../icon-button';
import { FileOutput } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import sheetApi from '@api/sheet';
// import docApi from '@api/doc';

export default function Image(props: any) {
    const { docType, plugins, setPlugin } = useChatState();

    const onInsertCell = async () => {
        if (docType === 'sheet') {
            await sheetApi.insertImage(props.src, 600, 400)
        } else {
            // await docApi.insertImage(props.src)
        }
    };
    const onAnalyze = () => {
        const plg = plugins.find(p => p.action === 'vision');
        if (plg) {
            plg['sourceImages'] = [props.src];
            setPlugin(plg)
        }
    }
    if (docType === 'doc') {
        return <img className='rounded' {...props} />
    }
    return (
        <div>
            <img className='rounded' {...props} />
            <div className="flex flex-row mb-2 w-full text-sm justify-start">
                <IconButton
                    title={`Insert image to ${docType === 'sheet' ? " Sheet" : "Doc"}`}
                    onClick={onInsertCell}
                    icon={FileOutput}
                    className=' w-auto ml-0 px-1 py-3 '
                >
                    Insert
                </IconButton>
                <IconButton
                    title={`Analyze if by Vision`}
                    onClick={onAnalyze}
                    icon={FileOutput}
                    className=' w-auto ml-0 px-1 py-3 '
                >
                    Analyze
                </IconButton>
            </div>
        </div>
    )
}
