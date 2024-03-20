import React, { useEffect, useState } from 'react';
import {
  Card,
  CardContent,
  CardTitle,
  CardActions,
  // RadioGroup,
} from "chat-list/components/ui/card";
import Form, { FormulaInfo } from './form'
import sheetApi from '@api/sheet'
import { getHeaderList, getValues, getValuesByRange } from 'chat-list/service/sheet';
import Loading from '../loading';
import { arrayToMarkdownTable, columnNum2letter, parseCellAddress } from 'chat-list/utils';
import Button from '../button';
import { useTranslation } from 'react-i18next'

interface ICardFormulaInfoProps {
  onSubmit: (value: string) => void;
}

export default function CardFormulaInfo(props: ICardFormulaInfoProps) {
  const { onSubmit } = props;
  const { t } = useTranslation(['sheet']);

  const [formValue, setFormValue] = useState<FormulaInfo>({});
  const [loading, setLoading] = useState(true)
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
  const onFormChange = (formValue: FormulaInfo) => {
    setFormValue(formValue)
  }
  const onSubmitForm = async () => {
    console.log(formValue)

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
    const content = `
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
    onSubmit?.(content);
  }
  useEffect(() => {
    init();
  }, [])
  return (
    <Card className="w-full">
      <CardTitle> {t('sheet.context.card_title', 'Confirm Context information')}</CardTitle>
      <CardContent className=" flex flex-row flex-wrap justify-center">
        <p dangerouslySetInnerHTML={{
          __html: t('sheet.context.description', '')
        }}>

        </p>
        {
          loading && <Loading className=' h-28' />
        }
        {
          !loading && <Form value={formValue} onChange={onFormChange} />
        }
      </CardContent>
      <CardActions>
        <Button
          action="set-sheet-info"
          className='mt-2'
          onClick={onSubmitForm}
        >
          {t('sheet.context.update', '')}
        </Button>
      </CardActions>
    </Card>
  );
}
