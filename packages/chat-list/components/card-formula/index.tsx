import React, { useState } from 'react';
import { Card, CardContent, CardTitle, CardActions, Input } from '@chatui/core';
import Button from '../button';
import sheetService from '@api/sheet';
import Markdown from 'chat-list/components/markdown';
import { FileOutput } from 'lucide-react';
interface ICardFormulaProps {
  content: string;
  expressoin: string;
}

export default function CardCreate(props: ICardFormulaProps) {
  const { content, expressoin } = props;
  const [value, setValue] = useState(expressoin || '');
  const [explain, setExplain] = useState(false);
  const handleApply = async () => {
    await sheetService.setFormula(value.replace('\n', ''));
  };
  const showExplain = () => {
    setExplain(!explain);
  }
  return (
    <Card className=" w-card">
      <CardTitle>Add Formula</CardTitle>
      <CardContent className=" flex flex-row flex-wrap justify-center">
        {/* <Markdown copyContentBtn={false}>{content}</Markdown> */}
        <div className="markdown w-full mt-2">
          <Input rows={2} value={value} onChange={(val) => setValue(val)} />
          <Button className='mt-1' action="create" color="primary" onClick={handleApply}>
            Apply
          </Button>
          {/* <div className='flex flex-row justify-end items-center w-full cu'>
            <FileOutput height={14} width={14} onClick={handleApply} />
            <span>Insert</span>
          </div> */}
        </div>

        {
          explain && (
            <Markdown
              className="markdown w-full mt-2"
              copyCodeBtn={true}
              copyContentBtn={false}>
              {content}
            </Markdown>
          )
        }
        <div className=' text-blue-500 w-full cursor-pointer text-left ' onClick={showExplain}>
          {explain ? 'Hide' : 'Show'} Explanation
        </div>
      </CardContent>
      <CardActions>

      </CardActions>
    </Card>
  );
}
