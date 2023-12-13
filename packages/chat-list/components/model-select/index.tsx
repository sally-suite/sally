import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "chat-list/components/ui/select"
import React from "react"

interface IModelSelectProps {
    value: string;
    onChange: (value: string) => void
}

export const ModelSelect = (props: IModelSelectProps) => {
    const { value, onChange } = props;
    return (
        <Select
            className=" h-9"
            value={value}
            defaultValue={'gpt-3.5-turbo'}
            onValueChange={onChange}
        >
            <SelectTrigger className="h-6 w-[100px] rounded-full">
                <SelectValue placeholder="Theme" />
            </SelectTrigger>
            <SelectContent side="top" className="-left-2 ">
                <SelectItem className="h-6 cursor-pointer" value="gpt-3.5-turbo">GPT-3.5</SelectItem>
                <SelectItem className="h-6 cursor-pointer" value="gpt-4">GPT-4</SelectItem>
            </SelectContent>
        </Select>
    )
}

export default ModelSelect;