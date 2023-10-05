import React, { useState } from 'react';
import { Card, CardContent, CardTitle, CardActions, Input } from '@chatui/core';
import Button from '../button';
import sheetService from '@api/sheet';
import Markdown from 'chat-list/components/markdown';
interface ICardFormulaProps {
  content: string;
  expressoin: string;
}

export default function CardCreate(props: ICardFormulaProps) {
  const { content, expressoin } = props;
  const [value, setValue] = useState(expressoin || '');

  const handleApply = async () => {
    await sheetService.setFormulaInRange(value.replace('\n', ''));
  };

  return (
    <Card size="xl" className=" w-card">
      <CardTitle>Add Formula</CardTitle>
      <CardContent className=" flex flex-row flex-wrap justify-center">
        {/* <Markdown copyContentBtn={false}>{content}</Markdown> */}
        <div className="markdown w-full mt-2">
          <Input rows={2} value={value} onChange={(val) => setValue(val)} />
          <p>Click Ok to apply formula to selected cell or range.</p>
        </div>
      </CardContent>
      <CardActions>
        <Button action="create" color="primary" onClick={handleApply}>
          Ok
        </Button>
      </CardActions>
    </Card>
  );
}
