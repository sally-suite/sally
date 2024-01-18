import { ChatContext } from 'chat-list/store/chatContext'
import React, { useContext, useEffect, useRef, useState } from 'react'
import CodeEditor from 'chat-list/components/code-editor';
import { editFunction } from './edit';
import sheetApi from '@api/sheet'
import { getHeaderList, getSheetInfo, getValues, getValuesByRange } from 'chat-list/service/sheet';
import { Textarea } from 'chat-list/components/ui/textarea';
import Button from 'chat-list/components/button';
import Markdown from 'chat-list/components/markdown';
import CardSheetInfo, { FormulaInfo } from 'chat-list/components/card-sheet-info/form';
import { func as writeFunction } from 'chat-list/tools/sheet/function/write-function'
import { arrayToMarkdownTable, columnNum2letter, parseCellAddress } from 'chat-list/utils';

export default function CoderRender() {
    const { plugin } = useContext(ChatContext);
    const [inputValue, setInputValue] = useState('');
    const [formValue, setFormValue] = useState<FormulaInfo>({});
    const [loading, setLoading] = useState(true)

    const [result, setResult] = useState('')
    const handleInputChange = (e) => {
        setInputValue(e.target.value);
    };
    const onFormChange = (formValue: FormulaInfo) => {
        setFormValue(formValue)
    }

    const handleButtonClick = async () => {

        const sheet = await sheetApi.getSheetInfo();
        const start = formValue.dataRangeCells.split(':')[0];
        console.log('start', start);
        // const { column, row } = parseCellAddress(start);
        const headStart = (formValue.header.range || formValue.dataRangeCells).split(':')[0];
        const headRange = parseCellAddress(headStart);
        const headers = formValue.header.names.map((h, i) => {
            const letter = columnNum2letter(headRange.column + i + 1)
            return `${h}<${letter}${headRange.row}>`
        }).join(' , ')
        console.log('headers', headers)
        let sampleData;

        if (formValue.headerInDataRange === 'Yes') {
            const values = await getValuesByRange(formValue.dataRangeCells);
            sampleData = values.slice(0, 3);
        } else {
            const values = await getValuesByRange(formValue.dataRangeCells);
            sampleData = [formValue.header.names].concat(values.slice(0, 3));
        }
        const context = `
Here is the information about sheet:

Spreadsheet include sheets: ${sheet.sheets.join(' , ')}.

Active sheet is ${sheet.current}.

Information about data range:
1. Header names: ${headers}
2. Data range : ${formValue.dataRangeCells}
3. Is header in data range: ${formValue.headerInDataRange}

`;
        const result = await writeFunction({
            requirements: inputValue,
            context
        })
        setResult(result);
    };
    const init = async () => {
        setLoading(true);
        const heads = await getHeaderList();
        const dataRangeCells = await sheetApi.getRangeA1Notation();
        setFormValue({
            header: {
                names: heads,
                range: dataRangeCells
            },
            dataRangeCells,
            headerInDataRange: 'Yes'
        })
        setLoading(false);
    }
    useEffect(() => {
        init();
    }, [])

    return (
        <div className="container flex flex-col mx-auto mt-2">
            <CardSheetInfo value={formValue} onChange={onFormChange} />
            <Textarea
                rows={5}
                value={inputValue}
                onChange={handleInputChange}
                className="border p-2 mt-2"
                placeholder="Please enter your function or formula requirements"
            />
            <Button
                className='mt-2'
                onClick={handleButtonClick}
            >
                Generate
            </Button>
            <Markdown className='mt-2'>
                {result}
            </Markdown>
        </div>
    );
}
