import React, { useEffect, useState } from 'react'
import { Textarea } from 'chat-list/components/ui/textarea';
import Button from 'chat-list/components/button';
import Markdown from 'chat-list/components/markdown';
import FileSelector from 'chat-list/components/file-selector'
import { IMessageBody } from 'chat-list/types/chat';
import { blobToBase64Image } from 'chat-list/utils';
import { chat } from 'chat-list/service/message';
import { ShieldAlert, XCircle } from 'lucide-react';
import GeminiSetting from 'chat-list/components/gemini-setting'
import { cn } from 'chat-list/lib/utils';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { Alert, AlertDescription, AlertTitle } from "chat-list/components/ui/alert"
import toast from 'chat-list/components/ui/use-toast';
import { useTranslation } from 'react-i18next';

export interface IVisionRenderProps {
    images: string[];
}

export default function VisionRender(props: IVisionRenderProps) {
    const { images: sourceImages = [] } = props;
    const { t } = useTranslation(['vision']);

    // const { plugin } = useContext(ChatContext);
    const [inputValue, setInputValue] = useState('');
    const [result, setResult] = useState('');
    const [images, setImages] = useState(sourceImages);
    const { value: tipVisible, setValue: setTipVisible } = useLocalStore('sheet-chat-vison-tip', true)
    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInputValue(e.target.value);
    };
    const convertMessage = (text: string, imgs: string[]): IMessageBody => {
        const images = imgs.map((url: string) => {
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
        const msg = convertMessage(inputValue, images);
        const reuslt = await chat({
            model: 'gemini-pro-vision',
            messages: [msg]
        });
        setResult(reuslt.content);
    }
    const extractTable = async () => {
        if (images.length === 0) {
            toast.fail('Please select an image.')
            return;
        }
        const prompt = 'Please help extract table info from image,return markdown format table.';
        const msg = convertMessage(prompt, images);
        const result = await chat({
            model: 'gemini-pro-vision',
            messages: [msg]
        });
        if (!result || !result.content) {
            return;
        }
        setResult(result.content);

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
        const msg = convertMessage(prompt, images);
        const reuslt = await chat({
            model: 'gemini-pro-vision',
            messages: [msg]
        });
        setInputValue('Preparing questions...');
        setInputValue(reuslt.content);
        // setResult(reuslt.content);
    }
    const closeTip = () => {
        setTipVisible(false);
    }
    useEffect(() => {
        if (sourceImages.length > 0) {
            initQuestions();
        }
    }, [sourceImages])
    return (
        <div className="flex flex-col p-2">
            {
                tipVisible && (
                    <Alert className=' relative'>
                        <ShieldAlert className="h-4 w-4" />
                        <AlertTitle></AlertTitle>
                        <AlertDescription>
                            <p dangerouslySetInnerHTML={{
                                __html: t("notes", '')
                            }}>
                                {/* This feature is based on the Google Gemini API,You can get the Gemini API Key at this link {" "}
                                <a
                                    className=" text-blue-700"
                                    target="_blank"
                                    href="https://makersuite.google.com/" rel="noreferrer"
                                >
                                    Gemini AI
                                </a>.
                                It&apos;s best for recognition of English, other languages are not guaranteed to be recognized.
                            */}
                            </p>
                            <GeminiSetting >
                                <b className=''>
                                    {t("go_to_set_gemini_api_key", '')}
                                </b>
                            </GeminiSetting>
                            <XCircle onClick={closeTip} className=" absolute top-1 w-5 h-5 right-1 opacity-50 text-gray-500 cursor-pointer" />

                        </AlertDescription>
                    </Alert>
                )
            }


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
                    {t("upload_images", '')}
                </FileSelector>
            </div>

            <Textarea
                rows={3}
                value={inputValue}
                onChange={handleInputChange}
                className="border p-2 mt-2"
                placeholder={t("please_upload_images", '')} />
            <div className='flex flex-row items-center'>
                <Button
                    className='mt-2 mx-2 sm:w-auto'
                    onClick={ask}
                >
                    {t("ask", '')}
                </Button>
                <Button
                    className='mt-2 mx-2 sm:w-auto'
                    onClick={extractTable}
                >
                    {t("extract_table", '')}
                </Button>
            </div>


            <Markdown className='mt-2'>
                {result}
            </Markdown>
        </div>
    );
}
