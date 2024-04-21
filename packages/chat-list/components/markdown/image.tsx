import React, { useRef, useState } from 'react'
import IconButton from '../icon-button';
import { FileOutput, LineChart } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';

import { base64ToFile, blobToBase64Image, buildChatMessage } from 'chat-list/utils';
// import docApi from '@api/doc';
// function getMimeType(base64Url: string) {
//     const matches = base64Url.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-+.]+);base64,/);
//     if (matches && matches.length > 1) {
//         return matches[1];
//     }
//     return null;
// }

// async function base64ToFile(base64Url: string, fileName: string) {
//     const mimeType = getMimeType(base64Url);

//     if (!mimeType) {
//         console.error('无法解析MIME类型');
//         return null;
//     }

//     const response = await fetch(base64Url);
//     const blob = await response.blob();

//     return new File([blob], fileName, { type: mimeType });
// }

export default function Image(props: any) {
    const { docType, plugin, plugins, setPlugin, sendMsg, user } = useChatState();
    const image = useRef(null);
    const [hover, setHover] = useState(false)
    const onInsertCell = async () => {
        const rect = (image.current as HTMLImageElement).getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;
        const imageData = props.src;
        // if (imageData.startsWith('http')) {
        //     // const file = await base64ToFile(props.src, 'iamge.png');
        //     // imageData = await blobToBase64Image(file);
        // }
        if (docType === 'sheet') {
            await sheetApi.insertImage(imageData, width, height)
        } else {
            await docApi.insertImage(imageData, width, height)
        }
    };
    const onAnalyze = async () => {
        const plg = plugins.find(p => p.action === 'vision');
        if (plg) {
            plg['sourceImages'] = [props.src];

            setPlugin(plg)
        }
        // const file = await base64ToFile(props.src, 'chart.png');
        // const text = `@Vision You're a professional data analyst,can you suggest three questions for me with answers?`

        // sendMsg(buildChatMessage({ text, fileList: [file] }, 'parts', 'user', {
        //     name: user.username
        // }))
    }

    const onMouseEnter = () => {
        setHover(true)
    }
    const onMouseLeave = () => {
        setHover(false)
    }

    if (docType === 'chat') {
        return <img ref={image} className='rounded' {...props} />
    }

    if (docType === 'doc') {

        return (
            <div className='relative' onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
                <img ref={image} className='rounded' {...props} />
                {
                    hover && (
                        <div className="inline-block text-sm justify-start absolute bottom-1 right-1">
                            <IconButton
                                title={`Insert image to document`}
                                onClick={onInsertCell}
                                icon={FileOutput}
                                className=' w-auto ml-0 px-1 py-3 '
                            >
                                Insert
                            </IconButton>
                        </div>
                    )
                }

            </div >
        )
    }
    return (
        <div className='relative' onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
            <img ref={image} className='rounded' {...props} />
            {
                hover && (
                    <div className="inline-block text-sm justify-start absolute bottom-1 right-1 space-x-1">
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
                )
            }

        </div>
    )
}
