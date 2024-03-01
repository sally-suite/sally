// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck
import React, { useRef } from 'react'
import IconButton from '../icon-button';
import { svgToImage } from 'chat-list/utils'
import useChatState from 'chat-list/hook/useChatState';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';
import { Plus } from 'lucide-react';

export default function MathMark(props: any) {
    const { docType } = useChatState();
    const container = useRef<HTMLElement>(null);
    const onInsert = async () => {
        console.log(container.current)
        const svg = container.current.childNodes[0] as SVGElement;
        const rect = svg.getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;
        const imageData = await svgToImage(svg)
        if (docType === 'sheet') {
            await sheetApi.insertImage(imageData, width, height)
        } else {
            await docApi.insertImage(imageData, width, height)
        }
    };
    return (

        <div className='flex flex-row items-start'>
            <mjx-container ref={container} {...props}>
            </mjx-container>
            <IconButton
                title='Insert to Doc'
                className='ml-0 p-0 w-5 h-5 '
                onClick={onInsert}
                icon={Plus}
            >

            </IconButton>
        </div>



    )
}
