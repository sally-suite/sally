import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "chat-list/components/ui/select";
import React, { useState } from "react";
import { MODEL_LIST, VISION_MODEL_LIST } from 'chat-list/config/llm';
import { GptModel } from "chat-list/types/chat";
import { USER_SET_GEMINI_API_KEY, USER_SET_OPENAI_API_KEY } from 'chat-list/config/openai';
import userApi from '@api/user'
import Modal from 'chat-list/components/modal'
import useLocalStore from "chat-list/hook/useLocalStore";
import { cn } from "chat-list/lib/utils";
import useChatState from "chat-list/hook/useChatState";
import { buildChatMessage } from "chat-list/utils";

// export const VISION_MODEL_LIST = [
//     {
//         value: 'gemini-pro-vision',
//         name: 'GEMINI PRO VISION'
//     },
//     {
//         value: 'gpt-4-vision-preview',
//         name: 'GPT-4 VISION'
//     }
// ];

interface IModelSelectProps {
    className?: string;
    list?: GptModel[];
    value: GptModel;
    onChange: (value: GptModel) => void;
    type?: 'chat' | 'vision'
}

export const ModelSelect = (props: IModelSelectProps) => {
    const { type = 'chat', className, value, onChange } = props;
    const [open, setOpen] = useState(false)
    const [models, setModels] = useState<{ value: string, name: string }[]>(type === 'chat' ? MODEL_LIST : VISION_MODEL_LIST);
    const { value: isAlert, setValue: setIsAlert } = useLocalStore('gemini-key-alert', false);
    const { appendMsg } = useChatState();
    const checkApiKey = async () => {
        if (isAlert) {
            return;
        }
        const key = await userApi.getUserProperty(USER_SET_GEMINI_API_KEY);
        if (!key) {
            setOpen(true);
        }
    }
    const onConfirm = () => {
        setOpen(false);
        setIsAlert(true);
    }
    const onValueChange = async (value: GptModel) => {
        if (value === 'gemini-pro') {
            checkApiKey();
        }
        // if (value === 'gpt-4o') {
        //     const apiKey = await userApi.getUserProperty(USER_SET_OPENAI_API_KEY);
        //     if (!apiKey) {
        //         appendMsg(buildChatMessage("Sorry, currently we don't provide GPT-4o modeling service, you can only experience gpt4o modeling with your own key!", 'text', 'assistant'));
        //         return;
        //     }
        // }
        onChange(value);
    }
    // useEffect(() => {
    //     // if (list.length > 0) {
    //     //     const ls = MODEL_LIST.filter(item => list.includes(item.value as GptModel));
    //     //     setModels(ls)
    //     // }
    //     // if (user) {
    //     //     if (user.version == 'standard'||) {
    //     //         const ls = MODEL_LIST.filter(item => item.name == 'gpt-4');
    //     //         setModels(ls)
    //     //     }
    //     // }
    // }, [user])
    return (
        <>
            <Select
                // className={cn('h-9', className)}
                value={value}
                defaultValue={'gpt-3.5-turbo'}
                onValueChange={onValueChange}
            >
                <SelectTrigger className={cn("h-6 min-w-[90px] rounded-full", className)}>
                    <SelectValue placeholder="Theme" />
                </SelectTrigger>
                <SelectContent side="top" className="-left-2 ">
                    {
                        models && (
                            models.map(item =>
                                <SelectItem hideIndicator={false} key={item.value} className="h-6 cursor-pointer" value={item.value}>
                                    {item.name}
                                </SelectItem>
                            )
                        )
                    }
                </SelectContent>
            </Select>
            <Modal
                title='No Gemini API Key'
                open={open}
                showConfirm={true}
                showClose={false}
                onConfirm={onConfirm}
                onClose={() => {
                    setOpen(false);
                    setIsAlert(true)
                }}
                confirmText="Ok"
            >
                <p className="px-1">
                    Sorry~ you haven&apos;t set up your Gemini API Key yet.You can get one at this link {" "}
                    <a
                        className=" text-blue-700"
                        target="_blank"
                        href="https://makersuite.google.com/" rel="noreferrer"
                    >
                        Gemini AI
                    </a>.
                </p>
            </Modal>
        </>

    )
}

export default ModelSelect;