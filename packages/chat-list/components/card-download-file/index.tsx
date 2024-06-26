import React, { useEffect, useRef } from 'react';
import {
    Card,
    CardContent,
    // RadioGroup,
} from "chat-list/components/ui/card";

interface ICardDownLoadProps {
    files: File[];
    // name: string;
}

export default function CardCreate(props: ICardDownLoadProps) {
    const { files } = props;
    const lk = useRef<HTMLDivElement>(null);
    const urls = useRef(files.map(file => {
        return {
            url: URL.createObjectURL(file),
            name: file.name
        }
    }));
    // const load = () => {
    //     lk.current.querySelectorAll('a').forEach((item, index) => {
    //         item.click();
    //     })
    // }
    // useEffect(() => {
    //     load();
    // }, [])
    return (
        <div ref={lk} className='flex flex-col markdown bubble text'>
            {
                urls.current.map((item, index) => (
                    <a key={index} className='link' href={item.url} download={item.name}>Download {item.name}</a>
                ))
            }
        </div>
    );
}
