import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "chat-list/components/ui/select"
import React, { useEffect, useState } from "react"
import { MODEL_LIST } from 'chat-list/config/llm'
import { GptModel } from "chat-list/types/chat";

interface IModelSelectProps {
    list?: GptModel[];
    value: GptModel;
    onChange: (value: GptModel) => void
}

export const ModelSelect = (props: IModelSelectProps) => {
    const { list = [], value, onChange } = props;
    const [models, setModels] = useState<{ value: string, name: string }[]>(MODEL_LIST)
    useEffect(() => {
        if (list.length > 0) {
            const ls = MODEL_LIST.filter(item => list.includes(item.value as GptModel));
            setModels(ls)
        }
    }, [list])
    return (
        <Select
            className=" h-9"
            value={value}
            defaultValue={'gpt-3.5-turbo'}
            onValueChange={onChange}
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
    )
}

export default ModelSelect;