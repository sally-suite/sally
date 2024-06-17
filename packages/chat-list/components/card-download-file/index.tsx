import React, { useRef } from 'react';
import {
    Card,
    CardContent,
    // RadioGroup,
} from "chat-list/components/ui/card";

interface ICardDownLoadProps {
    file: Blob;
    name: string;
}

export default function CardCreate(props: ICardDownLoadProps) {
    const { file, name } = props;
    const url = useRef(URL.createObjectURL(file))
    return (
        <div className='markdown bubble text'>
            <a className='link' href={url.current} download={name}>Download File</a>
        </div>
    );
}
