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
import { func as explainFunction } from 'chat-list/tools/sheet/function/explain-function'

import { arrayToMarkdownTable, columnNum2letter, parseCellAddress } from 'chat-list/utils';
import Loading from '../loading';
import { useTranslation } from 'react-i18next'

export default function CoderRender() {
    const { t } = useTranslation(['base', 'function']);
    const context = useContext(ChatContext);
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

    const buildContext = async () => {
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

Sample data:
${arrayToMarkdownTable(sampleData)}
`;
        return context;
    }

    const generate = async () => {
        const dataContext = await buildContext();
        const result = await writeFunction({
            requirements: inputValue,
            dataContext,
            context,
        } as any)
        setResult(result);
    };
    const explain = async () => {
        const context = await buildContext();

        const result = await explainFunction({
            expression: inputValue,
            dataContext: context
        })
        setResult(result);
    }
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
        <div className="p-2 flex flex-col mx-auto mt-2">
            {
                loading && (
                    <Loading className=' h-40' text={t('function:load_sheet_info', 'Loading Sheet Info')} />
                )
            }
            {
                !loading && (
                    <CardSheetInfo value={formValue} onChange={onFormChange} />
                )
            }
            <Textarea
                rows={3}
                value={inputValue}
                onChange={handleInputChange}
                className="border p-2 mt-2"
                placeholder={t('function:placeholder')}
            />
            <div className='flex flex-row items-center mt-2'>
                <Button
                    className=' mx-2'
                    onClick={generate}
                >
                    {t('function:generate')}
                </Button>
                <Button
                    className=' mx-2'
                    onClick={explain}
                >
                    {t('function:explain')}
                </Button>
            </div>

            <Markdown className='mt-2'>
                {result}
            </Markdown>
        </div>
    );
}
