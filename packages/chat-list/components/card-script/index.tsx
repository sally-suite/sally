import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardTitle, CardActions } from '@chatui/core';
import sheetService from '@api/sheet';
import { Play } from 'lucide-react';
import IconButton from '../button';

interface ICardFormulaProps {
  script: string;
}

export default function CardScript(props: ICardFormulaProps) {
  const { script } = props;
  const [value, setValue] = useState(script || '');
  const [running, setRunning] = useState(true)
  const onRun = async () => {
    setRunning(true);
    await sheetService.runScript(value.replace('\n', ''), 'editSheet');
    setRunning(false);
  }
  useEffect(() => {
    onRun();
  }, [])
  return (
    <Card className="w-full">
      <CardTitle>Run Script</CardTitle>
      <CardContent className=" flex flex-row flex-wrap justify-center">
        <div className="markdown w-full mt-2">
          <pre className='bg-slate-700 p-1 rounded'>
            <code>
              {value}
            </code>
          </pre>

          <div className='flex flex-row justify-start items-center w-full'>
            <IconButton
              loading={running}
              // title={`Run code`}
              onClick={onRun}
              className='ml-0 mt-2'
              icon={Play}
            >
              {
                running && 'Running'
              }
              {
                !running && 'Run Code'
              }
            </IconButton>
          </div>
        </div>
      </CardContent>
      <CardActions>

      </CardActions>
    </Card>
  );
}
