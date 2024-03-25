import React, { useEffect, useState } from 'react'
import sheetApi from '@api/sheet'
import { arrayToMarkdownTable } from 'chat-list/utils';
import DataTable from 'chat-list/components/data-table'
interface ISelectedRangeProps {
    onSelect: (text: string[][]) => void;
}

export default function index(props: ISelectedRangeProps) {
    const { onSelect } = props;

    const [text, setText] = useState<string[][]>([])
    function init() {
        // Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, function (eventArgs) {
        //     // 处理文档选择文本事件
        //     let selectedData = Office.context.document.getSelectedDataAsync(Office.CoercionType.Table, function (result) {
        //         if (result.status === Office.AsyncResultStatus.Succeeded) {
        //             console.log("Selected text: " + result.value);
        //             setText(result.value)
        //         } else {
        //             console.error("Error getting selected text: " + result.error.message);
        //         }
        //     });
        // });
        sheetApi.registSelectEvent((address: string, text: string[][]) => {
            console.log(address, text)
            // if (text.length == 1 && text[0].length == 1) {
            //     setText([]);
            //     onSelect?.([]);
            //     return;
            // }
            // setText(text);
            // onSelect?.(text);
        })
    }
    useEffect(() => {
        init()
    }, [])
    if (text.length == 0) {
        return null;
    }
    return (
        <div className='markdown p-1 pt-0 mb-1 max-h-36 overflow-auto'>
            {/* <DataTable data={text} /> */}
        </div>
    )
}
