import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "chat-list/components/ui/select"
import React, { useContext, useState } from "react"
import { MODEL_LIST } from 'chat-list/config/llm'
import { GptModel } from "chat-list/types/chat";
import { USER_SET_GEMINI_API_KEY } from 'chat-list/config/openai';
import userApi from '@api/user'
import Modal from 'chat-list/components/modal'
import useLocalStore from "chat-list/hook/useLocalStore";
import { UserContext } from "chat-list/store/userContext";
import OpenaiSetting from 'chat-list/components/openai-setting';
import GeminiSetting from 'chat-list/components/gemini-setting'
import { ChatContext } from "chat-list/store/chatContext";

interface IModelSelectProps {
    list?: GptModel[];
    value: GptModel;
    onChange: (value: GptModel) => void
}

export const ModelSelect = (props: IModelSelectProps) => {
    const { value, onChange } = props;
    const [open, setOpen] = useState(false)
    const { user } = useContext(UserContext);
    const { model } =
        useContext(ChatContext);
    const [models, setModels] = useState<{ value: string, name: string }[]>(MODEL_LIST);
    const { value: isAlert, setValue: setIsAlert } = useLocalStore('gemini-key-alert', false);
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
    const onValueChange = (value: GptModel) => {
        if (value === 'gemini-pro') {
            checkApiKey();
        }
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
                className=" h-9"
                value={value}
                defaultValue={'gpt-3.5-turbo'}
                onValueChange={onValueChange}
            >
                <SelectTrigger className="h-6 min-w-[90px] rounded-full">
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
            {
                user.state === 'free' && model.startsWith('gpt') && (
                    <OpenaiSetting />
                )
            }
            {
                model.startsWith('gemini') && (
                    <GeminiSetting />
                )
            }
        </>

    )
}

export default ModelSelect;