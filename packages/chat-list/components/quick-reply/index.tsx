import { QuickReplyItem } from 'chat-list/types/message'
import React from 'react'
import Tolltip from 'chat-list/components/tooltip'
import ToolList from 'chat-list/components/tool-list';

interface IQuickReplyProps {
    items: QuickReplyItem[];
    quickReply: (item: QuickReplyItem, index: number) => void;
}

export default function QuickReply(props: IQuickReplyProps) {
    const { items, quickReply } = props;
    const onClickItem = (item: QuickReplyItem, index: number) => {
        quickReply(item, index)
    }
    // if (items.length == 0) {
    //     return null;
    // }
    return (
        <div className='flex flex-row text-xs w-full flex-wrap '>
            <div className="mr-1 mb-1">
                <ToolList />
            </div>
            {
                items.map((item, i) => {
                    if (item.tip) {
                        return (
                            <Tolltip key={item.code} tip={item.tip}>
                                <div className='mb-1 mr-1 px-2 h-5 rounded-full border bg-popover cursor-pointer hover:bg-accent' key={item.code} onClick={onClickItem.bind(null, item, i)}>
                                    {item.name}
                                </div>
                            </Tolltip>

                        )
                    } else {
                        return (
                            <div className='mb-1 mr-1 px-2 h-5 rounded-full border bg-popover cursor-pointer hover:bg-accent' key={item.code} onClick={onClickItem.bind(null, item, i)}>
                                {item.name}
                            </div>
                        )
                    }
                })
            }
        </div>
    )
}
