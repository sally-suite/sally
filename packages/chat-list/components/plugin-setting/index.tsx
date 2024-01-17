import React, { useContext } from 'react'
import { Checkbox } from 'chat-list/components/ui/checkbox';
import Tooltip from 'chat-list/components/tooltip'
import { ChatContext } from 'chat-list/store/chatContext'
import { buildChatMessage } from 'chat-list/utils';
import CardSheetInfo from '../card-sheet-info';

export default function PluginSetting() {
    const { dataAsContext, setDataAsContext, appendMsg, setDataContext } = useContext(ChatContext)
    const onCheckedChange = (check: boolean) => {
        if (check) {
            const msg = buildChatMessage(<CardSheetInfo onSubmit={(content: string) => {
                setDataContext(content);
                appendMsg(buildChatMessage(content, 'text', 'user'));
            }} />, 'card', 'assistant');
            appendMsg(msg);
        }
        setDataAsContext(check)
    }

    return (
        <div className="flex items-center space-x-2 p-1 pt-0 mb-1 max-h-36 overflow-auto ">
            <Tooltip tip="Using Selection or Table Data as Context" className=' flex items-center cursor-pointer' >
                <Checkbox checked={dataAsContext} id="data-context" onCheckedChange={onCheckedChange} />
                <label
                    htmlFor="data-context"
                    className="text-sm ml-1 leading-none cursor-pointer peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                >
                    Data as context
                </label>
            </Tooltip>
        </div>
    )
}
