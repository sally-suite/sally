import { ChatContext } from 'chat-list/store/chatContext'
import React, { useContext, useState } from 'react'
import { Textarea } from 'chat-list/components/ui/textarea';
import Button from 'chat-list/components/button';
import Markdown from 'chat-list/components/markdown';
import FileSelector from 'chat-list/components/file-selector'
import { IChatMessage } from 'chat-list/types/message';
import { IMessageBody } from 'chat-list/types/chat';
import { blobToBase64Image } from 'chat-list/utils';
import { chat } from 'chat-list/service/message';
import { XCircle } from 'lucide-react';
import GeminiSetting from 'chat-list/components/gemini-setting'
export default function CoderRender() {
    const { plugin } = useContext(ChatContext);
    const [inputValue, setInputValue] = useState('');
    const [result, setResult] = useState('');
    const [images, setImages] = useState([])
    const [files, setFiles] = useState([])
    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInputValue(e.target.value);
    };
    const convertMessage = async (message: IChatMessage): Promise<IMessageBody> => {
        const { text, files } = message;
        const ps = files.filter(p => p.type.startsWith('image')).map(async (file) => {
            const url = await blobToBase64Image(file);
            return {
                type: 'image_url',
                image_url: {
                    url
                }
            }
        });

        const images = await Promise.all(ps);
        const msgs: any = [{ type: 'text', text: text }, ...images];
        return {
            role: 'user',
            content: msgs
        }
    }
    const ask = async () => {
        const msg = await convertMessage({ text: inputValue, files, type: 'parts' } as any);
        const reuslt = await chat({
            model: 'gemini-pro-vision',
            messages: [msg]
        });
        setResult(reuslt.content);
    }
    const extractTable = async () => {
        const prompt = 'Please help extract table info from image.';
        const msg = await convertMessage({ text: prompt, files, type: 'parts' } as any);
        const reuslt = await chat({
            model: 'gemini-pro-vision',
            messages: [msg]
        });
        setResult(reuslt.content);
    }
    const onFileSelect = (files: File[]) => {
        const imgs = files.map(file => window.URL.createObjectURL(file))
        setImages(images.concat(imgs))
        setFiles(files);
    }
    const removeImage = (index: number) => {
        setImages(images.filter((_, i) => i !== index))
        setFiles(files.filter((_, i) => i !== index))
    }

    return (
        <div className="flex flex-col  mt-2 p-2">
            <div className=' grid grid-cols-3 sm:grid-cols-6 gap-1 '>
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
            <div className='flex flex-row justify-start'>
                <FileSelector config={{ maxFiles: 9, multiple: true }} onSelect={onFileSelect} >
                    Upload Image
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
