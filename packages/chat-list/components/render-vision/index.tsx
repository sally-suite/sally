import React, { useEffect, useState } from 'react'
import { Textarea } from 'chat-list/components/ui/textarea';
import Button from 'chat-list/components/button';
import Markdown from 'chat-list/components/markdown';
import FileSelector from 'chat-list/components/file-selector'
import { IMessageBody } from 'chat-list/types/chat';
import { blobToBase64Image } from 'chat-list/utils';
import { chat } from 'chat-list/service/message';
import { XCircle } from 'lucide-react';
import GeminiSetting from 'chat-list/components/gemini-setting'
import { cn } from 'chat-list/lib/utils';

export interface IVisionRenderProps {
    images: string[];
}

export default function VisionRender(props: IVisionRenderProps) {
    const { images: sourceImages = [] } = props;
    // const { plugin } = useContext(ChatContext);
    const [inputValue, setInputValue] = useState('');
    const [result, setResult] = useState('');
    const [images, setImages] = useState(sourceImages);
    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInputValue(e.target.value);
    };
    const convertMessage = async (text: string, imgs: string[]): Promise<IMessageBody> => {
        const images = imgs.map(async (url: string) => {
            return {
                type: 'image_url',
                image_url: {
                    url
                }
            }
        });

        // const images = await Promise.all(ps);
        const msgs: any = [{ type: 'text', text: text }, ...images];
        return {
            role: 'user',
            content: msgs
        }
    }
    const ask = async () => {
        const msg = await convertMessage(inputValue, images);
        const reuslt = await chat({
            model: 'gemini-pro-vision',
            messages: [msg]
        });
        setResult(reuslt.content);
    }
    const extractTable = async () => {
        const prompt = 'Please help extract table info from image.';
        const msg = await convertMessage(prompt, images);
        const reuslt = await chat({
            model: 'gemini-pro-vision',
            messages: [msg]
        });
        setResult(reuslt.content);
    }
    const onFileSelect = async (files: File[]) => {
        const imgs = await Promise.all(files.map(file => blobToBase64Image(file)));
        setImages(images.concat(imgs))
        // setFiles(files);
    }
    const removeImage = (index: number) => {
        setImages(images.filter((_, i) => i !== index))
        // setFiles(files.filter((_, i) => i !== index))
    }
    const initQuestions = async () => {
        const prompt = `You're a data analytics expert,can you recommend three questions about this image?`;
        const msg = await convertMessage(prompt, images);
        const reuslt = await chat({
            model: 'gemini-pro-vision',
            messages: [msg]
        });
        setInputValue('Preparing questions...');
        setInputValue(reuslt.content);
        // setResult(reuslt.content);
    }
    useEffect(() => {
        if (sourceImages.length > 0) {
            initQuestions();
        }
    }, [sourceImages])

    return (
        <div className="flex flex-col p-2">
            <div className={cn(['grid grid-cols-3 sm:grid-cols-6 gap-1'])}>
                {
                    images.map((img, i) => {
                        return (
                            <div key={i} className=' relative' >
                                <img className=' rounded border' src={img} alt="" />
                                <XCircle onClick={removeImage.bind(null, i)} className=" absolute top-1 w-4 h-4 right-1  cursor-pointer" />

                            </div>
                        )
                    })
                }
            </div>
            <div className='flex flex-row justify-start mt-2'>
                <FileSelector config={{ maxFiles: 9, multiple: true }} onSelect={onFileSelect} >
                    Upload Images
                </FileSelector>
            </div>

            <Textarea
                rows={3}
                value={inputValue}
                onChange={handleInputChange}
                className="border p-2 mt-2"
                placeholder="Please upload images and enter your question or extract table from image."
            />
            <div className='flex flex-row items-center'>
                <Button
                    className='mt-2 mx-2'
                    onClick={ask}
                >
                    Ask
                </Button>
                <Button
                    className='mt-2 mx-2'
                    onClick={extractTable}
                >
                    Extract Table
                </Button>
            </div>
            <p className='p-1'>
                <b>Notes:</b>
                This feature is based on the Google Gemini API,You can get the Gemini API Key at this link {" "}
                <a
                    className=" text-blue-700"
                    target="_blank"
                    href="https://makersuite.google.com/" rel="noreferrer"
                >
                    Gemini AI
                </a>.
                It&apos;s best for recognition of English, other languages are not guaranteed to be recognized.
            </p>
            <div className='my-1'>
                <GeminiSetting >
                    <b className=''>
                        Set Gemini API Key
                    </b>
                </GeminiSetting>
            </div>

            <Markdown className='mt-2'>
                {result}
            </Markdown>
        </div>
    );
}
