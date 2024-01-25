import React from 'react'
import IconButton from '../icon-button';
import { FileOutput, LineChart } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import sheetApi from '@api/sheet';
import { blobToBase64, buildChatMessage } from 'chat-list/utils';
// import docApi from '@api/doc';
function getMimeType(base64Url: string) {
    const matches = base64Url.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-+.]+);base64,/);
    if (matches && matches.length > 1) {
        return matches[1];
    }
    return null;
}

async function base64ToFile(base64Url: string, fileName: string) {
    const mimeType = getMimeType(base64Url);

    if (!mimeType) {
        console.error('无法解析MIME类型');
        return null;
    }

    const response = await fetch(base64Url);
    const blob = await response.blob();

    return new File([blob], fileName, { type: mimeType });
}

export default function Image(props: any) {
    const { docType, plugin, plugins, setPlugin, sendMsg, user } = useChatState();

    const onInsertCell = async () => {
        if (docType === 'sheet') {
            await sheetApi.insertImage(props.src, 600, 400)
        } else {
            // await docApi.insertImage(props.src)
        }
    };
    const onAnalyze = async () => {
        // const plg = plugins.find(p => p.action === 'vision');
        // if (plg) {
        //     plg['sourceImages'] = [props.src];
        //     setPlugin(plg)
        // }
        const file = await base64ToFile(props.src, 'chart.png');
        const text = `@Vision You're a professional data analyst,can you suggest three questions for me with answers?`

        sendMsg(buildChatMessage({ text, fileList: [file] }, 'parts', 'user', {
            name: user.username
        }))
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
                    title={`Analyze by Vision`}
                    onClick={onAnalyze}
                    icon={LineChart}
                    className=' w-auto ml-0 px-1 py-3 '
                >
                    Analyze
                </IconButton>
            </div>
        </div>
    )
}
