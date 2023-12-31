import React, { useCallback, useContext, useEffect, useState } from "react";
import { List, ListItem } from "@chatui/core";
import { LucideIcon } from "lucide-react";
import { capitalizeFirstLetter } from "chat-list/utils";
// import Icon from 'chat-list/components/icon'
// import { LucideIcon } from "lucide-react";

interface IMention {
    name: string, avatar?: string, icon?: string
}

interface ICommandsProps {
    mentions: IMention[];
    input: string;
    onSelect: (item: IMention) => void;
    className?: string;
    style?: React.CSSProperties;
    cursorPosition: number;
}

export const fetchMentions = (mentions: IMention[], mentionInput: string) => {
    return mentions.filter(item => item.name.toLowerCase().startsWith(mentionInput.toLowerCase()));
}

export const fetchMetionByInput = (mentions: IMention[], input: string, cursorPosition: number) => {
    const mentionInput = input.slice(input.lastIndexOf('@') + 1, cursorPosition);
    const newMentions = fetchMentions(mentions, mentionInput);
    return newMentions;
}

export const completeTextWithMetion = (mentions: IMention[], input: string, cursorPosition: number) => {
    if (input.endsWith(' ')) {
        return '';
    }
    const list = fetchMetionByInput(mentions, input, cursorPosition);
    if (list.length == 0) {
        return '';
    }
    const mention = list[0];
    const preMentionText = input.slice(0, input.lastIndexOf('@') + 1);
    const newText = preMentionText + capitalizeFirstLetter(mention.name) + ' ' + input.slice(cursorPosition);
    return newText;
}

export const completeTextWithSelectedMetion = (mention: IMention, input: string, cursorPosition: number) => {
    const preMentionText = input.slice(0, input.lastIndexOf('@') + 1);
    const newText = preMentionText + capitalizeFirstLetter(mention.name) + ' ' + input.slice(cursorPosition);
    return newText;
}

export default React.memo(function Commands(props: ICommandsProps) {
    const { input, onSelect, className = "", mentions = [], style = {}, cursorPosition } = props;
    const [bottom, setBottom] = useState(0);
    const [list, setList] = useState([]);
    const [mentionInput, setMentionInput] = useState('');
    const [showMentionList, setShowMentionList] = useState(false);

    const onSelectCommand = (item: IMention) => {
        if (onSelect) {
            onSelect(item);
        }
    };
    const onInputChange = () => {
        if (!input) {
            setShowMentionList(false);
            return;
        }
        if (input.endsWith('@')) {
            setShowMentionList(true);
            setList(mentions);
            return;
        }
        if (input.endsWith(' ')) {
            setMentionInput('');
            setShowMentionList(false);
            setList([]);
            return;
        }
        const newMentions = fetchMetionByInput(mentions, input, cursorPosition)
        setList(newMentions);
        setMentionInput(mentionInput);
    }

    // const handleMentionSelect = (mention: any) => {
    //     const preMentionText = input.slice(0, input.lastIndexOf('@') + 1);
    //     const newText = preMentionText + mention.name + ' ' + input.slice(cursorPosition);

    //     setMentionInput('');
    //     setShowMentionList(false);
    // }
    // const handleKeyPress = useCallback((e: KeyboardEvent) => {
    //     if (e.key === 'Enter') {
    //         if (showMentionList && list.length > 0) {
    //             
    //             e.preventDefault();
    //             e.stopPropagation();
    //             handleMentionSelect(list[0]);

    //         } else {
    //             // Handle Enter key press, e.g., submit the form or perform some other action.
    //             console.log('Enter key pressed');
    //         }
    //     }
    // }, [showMentionList, list]);



    useEffect(() => {
        onInputChange()
    }, [input]);


    if (!showMentionList) {
        return null;
    }

    return (
        <div
            className={` relative markdown ml-0 mr-0  ${className}`}
            style={{
                width: "auto",
                // margin: "0 12px 0 12px",
                bottom,
                zIndex: 200,
                ...style,
            }}
        >
            <List className=" absolute left-0 shadow-md border bg-popover rounded-md bottom-4 transition-all right-0 max-h-96 overflow-auto">
                {list.map((item) => {
                    const ItemIcon = item.icon as LucideIcon;

                    return (
                        <ListItem
                            className={` markdown cursor-pointer hover:bg-gray-100 p-1 ${list.length == 1 ? "bg-gray-200" : ""
                                }`}
                            key={item.name}
                            content={
                                <>
                                    <div className="flex flex-row items-start  ">
                                        {/* <span className="flex items-center w-6 h-6"> */}
                                        {/* {item.icon && typeof item.icon == 'string' && (
                                                <Icon name={item.icon} style={{ height: 16, width: 16 }} />
                                            )} */}
                                        <div>
                                            <div className="flex flex-row items-center">
                                                {item.icon && typeof item.icon == 'object' && (
                                                    <ItemIcon height={16} width={16} className="flex-shrink-0" />
                                                )}
                                                {
                                                    item.name === 'sally' && "👱‍♀️"
                                                }
                                                <span className="ml-1">{capitalizeFirstLetter(item.name)}</span>
                                            </div>
                                            <div className="pl-5 mt-1">
                                                {item.description}
                                            </div>


                                        </div>
                                        {/* {(!item.icon && item.avatar) && <img src={item.avatar} className="w-4 h-4 mr-2" />} */}
                                        {/* </span> */}


                                        {/* <span className="ml-1"><code>@{item.name}</code>{' '}{item.description}</span> */}
                                    </div>
                                </>

                            }
                            onClick={onSelectCommand.bind(this, item)}
                        />
                    );
                })}
            </List>
        </div>
    );
});

