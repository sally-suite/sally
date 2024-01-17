import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardTitle } from '@chatui/core';
import Form, { FormulaInfo } from './form'
import sheetApi from '@api/sheet'
import { getHeaderList } from 'chat-list/service/sheet';
import Loading from '../loading';
import { columnNum2letter, parseCellAddress } from 'chat-list/utils';
interface ICardFormulaInfoProps {
  onSubmit: (value: string) => void;
}

export default function CardFormulaInfo(props: ICardFormulaInfoProps) {
  const { onSubmit } = props;
  const [formValue, setFormValue] = useState<FormulaInfo>({});
  const [loading, setLoading] = useState(true)
  const init = async () => {
    setLoading(true);
    const heads = await getHeaderList();
    const dataRangeCells = await sheetApi.getRangeA1Notation();
    setFormValue({
      headers: heads.join(','),
      dataRangeCells,
      headerInDataRange: 'Yes'
    })
    setLoading(false);
  }
  const onSubmitForm = async () => {
    const sheet = await sheetApi.getSheetInfo();

    const start = formValue.dataRangeCells.split(':')[0];
    const { column, row } = parseCellAddress(start);
    const headers = formValue.headers.split(',').map((h, i) => {
      const letter = columnNum2letter(column + i + 1)
      return `${h}<${letter}${row}>`
    }).join(' , ')
    const content = `
Here is the information about sheet:

Spreadsheet include sheets: ${sheet.sheets.join(' , ')}.
Active sheet is ${sheet.current}.
Information about data range:
1. Data range cells: ${formValue.dataRangeCells}
2. Header names: ${headers}
3. Header in data range: ${formValue.headerInDataRange}`;
    onSubmit?.(content);
  }
  useEffect(() => {
    init();
  }, [])
  return (
    <Card className="w-full">
      <CardTitle>Confirm Sheet data information</CardTitle>
      <CardContent className=" flex flex-row flex-wrap justify-center">
        <p>
          In order to provide better service, the sheet information needs to be collected.
        </p>
        {
          loading && <Loading className=' h-28' />
        }
        {
          !loading && <Form value={formValue} onSubmit={onSubmitForm} />
        }

      </CardContent>
    </Card>
  );
}
