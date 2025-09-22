import React, { useState } from 'react';
import { Textarea } from 'chat-list/components/ui/textarea';
import Button from 'chat-list/components/button';
import Markdown from 'chat-list/components/markdown';
import { useTranslation } from 'react-i18next';
import { ImageGenerations } from 'chat-list/types/image';
import gpt from '@api/gpt';
import { chatByPrompt, chatByTemplate } from 'chat-list/service/message';
import FileSelector from 'chat-list/components/file-selector';
import FileList from 'chat-list/components/composer/Composer/FileList';
import { Paperclip } from 'lucide-react';
import { blobToBase64Image, resizeImg } from 'chat-list/utils';
import { IChatMessage } from 'chat-list/types/message';
import { IMessageBody } from 'chat-list/types/chat';
export default function VisionRender() {
    const { t } = useTranslation(['base', 'image']);
    // const { plugin } = useContext(ChatContext);
    const [inputValue, setInputValue] = useState('');
    const [messages, setMessages] = useState([]);
    const [error, setError] = useState('');
    const [fileList, setFileList] = useState<File[]>([]);

    const onFileSelect = async (files: File[]) => {
        const oldFiles = fileList.filter((file: File) => !files.some((item: File) => item.name === file.name && item.size === file.size));
        const newFiles = oldFiles.concat(files);
        setFileList(newFiles);
    };
    const onFileRemove = (index: number) => {
        const newFiles = fileList.filter((item, i) => i !== index);
        setFileList(newFiles);
    };
    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInputValue(e.target.value);
    };
    const convertMessage = async (message: IChatMessage): Promise<IMessageBody> => {
        const { type, text, files } = message;
        const ps = files.filter(p => p.type.startsWith('image')).map(async (file) => {
            const base64 = await blobToBase64Image(file);
            const url = await resizeImg(base64, 1024, 1024);
            // console.log(url)
            return {
                type: 'image_url',
                image_url: {
                    url
                }
            };
        });

        const images = await Promise.all(ps);
        const msgs: any = [{ type: 'text', text: text }, ...images];
        return {
            role: 'user',
            content: msgs
        };
    };
    const ask = async () => {
        setError('');
        if (!inputValue) {
            return;
        }
        const tpl = `Convert the following user input into a detailed, fluent English prompt for image generation. 
The prompt should describe the subject, style, details, lighting, and atmosphere in a natural and creative way.

User input: "{{input}}"

Output only the English prompt, no explanations.
`
        const res = await chatByTemplate(tpl, {
            input: inputValue
        }, {
            stream: false
        })
        const content = res?.content;
        console.log(content)
        if (!content) {
            setError(t('image:fail'));
            return;
        }
        const msg = await convertMessage({ files: fileList, text: content } as any);
        const result = await gpt.chat({
            messages: [msg],
            model: 'gemini-2.5-flash-image',
            stream: false
        }) as any;
        console.log(result)
        // if (!result.images?.[0]?.image_url?.url) {
        //     return {
        //         created: 0,
        //         data: []
        //     }
        // }
        if (result.images?.[0]?.image_url?.url) {
            // const content = `![image](${result.data[0].url})\n\n**Prompt:**\n\n${result?.data?.[0].revised_prompt}`
            const content = `![image](${result.images?.[0]?.image_url?.url})`;
            setMessages([...messages, content]);
        } else {
            setError(t('image:fail'));
        }
    };

    return (
        <div className="flex flex-col p-2 h-full">
            <Textarea
                rows={3}
                value={inputValue}
                onChange={handleInputChange}
                className="border p-2 mt-2"
                placeholder={t('image:placeholder')}
            />
            <FileList
                fileList={fileList}
                onFileRemove={onFileRemove}
            />
            <div className='flex flex-row items-center justify-start mt-2'>
                <FileSelector
                    icon={Paperclip} config={{
                        maxSize: 20 * 1014 * 1024,
                        maxFiles: 2,
                        multiple: true,
                        accept: {
                            image: true,
                            text: false,
                            xlsx: false
                        }
                    }}
                    onSelect={onFileSelect}
                >
                    {t('base:common.attach_file', 'Attach File')}
                </FileSelector>
            </div>
            <div className=' text-red-500 mt-2'>
                {error}
            </div>

            <div className='flex flex-row items-center'>
                <Button
                    className='mt-2 sm:w-auto'
                    onClick={ask}
                >
                    {t('image:generate')}
                </Button>
            </div>
            <div className='flex-1 mt-4 overflow-auto'>
                {
                    messages.map((msg, index) => {
                        return (
                            <Markdown key={index} className='mt-2 p-2'>
                                {msg}
                            </Markdown>
                        );
                    })
                }
            </div>
        </div>
    );
}
