import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardTitle, CardActions, Input } from '@chatui/core';
import Button from '../button';
import sheetService from '@api/sheet';
import Markdown from 'chat-list/components/markdown';
import BubbleMenu from 'chat-list/components/bubble-menu'
import { FileOutput } from 'lucide-react';
import Form, { FormulaInfo } from './form'
import sheetApi from '@api/sheet'
import { getHeaderList } from 'chat-list/service/sheet';
import Loading from '../loading';
interface ICardFormulaInfoProps {
  onSubmit: (value: FormulaInfo) => void;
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
  useEffect(() => {
    init();
  }, [])
  return (
    <Card className="w-full">
      <CardTitle>Forumla Context</CardTitle>
      <CardContent className=" flex flex-row flex-wrap justify-center">
        {
          loading && <Loading className=' h-28' />
        }
        {
          !loading && <Form value={formValue} onSubmit={onSubmit} />
        }
        <p>
          In order to better generate the function, the above information needs to be collected.
        </p>
      </CardContent>
    </Card>
  );
}
