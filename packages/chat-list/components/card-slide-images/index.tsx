import React from 'react';
import {
    Card,
    CardContent,
    CardTitle,
    // RadioGroup,
} from "chat-list/components/ui/card";
import slideApi from '@api/slide';
import IconButton from 'chat-list/components/icon-button';
import { FileOutput } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { proxyImage } from 'chat-list/utils';

interface ICardImagesProps {
    title: string;
    images: string[];
}

export default function CardSlideImages(props: ICardImagesProps) {
    const { title, images } = props;
    const { t } = useTranslation();

    const insert = async (index: number) => {
        const img = images[index];
        const base64 = await proxyImage(img)
        await slideApi.insertImage(base64);
    }
    return (
        <Card className="w-full">
            <CardTitle>{title}</CardTitle>
            <CardContent className="w-full">
                <div className='grid grid-cols-2 gap-1'>
                    {images.map((item, index) => {
                        return (
                            <div key={index} className="relative"  >
                                <IconButton
                                    onClick={insert.bind(null, index)}
                                    icon={FileOutput}
                                    className=' w-auto ml-0 px-1 py-3 border-none absolute top-1 right-1 '
                                >
                                </IconButton>
                                <img style={{ width: '100%', height: 'auto' }} src={item} alt={title} ></img>
                            </div>
                        )
                    })}
                </div>
            </CardContent>
        </Card>
    );
}
