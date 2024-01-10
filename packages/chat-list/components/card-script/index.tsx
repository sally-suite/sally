import React, { useContext, useEffect, useState } from 'react';
import { Card, CardContent, CardTitle, CardActions } from '@chatui/core';
import sheetService from '@api/sheet';
import { Edit, Play } from 'lucide-react';
import IconButton from '../button';
import { ChatContext } from 'chat-list/store/chatContext';
import { buildChatMessage } from 'chat-list/utils';

interface ICardFormulaProps {
  script: string;
}

export default function CardScript(props: ICardFormulaProps) {
  const { script } = props;
  const { setPlugin, plugins } = useContext(ChatContext)
  const [value, setValue] = useState(script || '');
  const [running, setRunning] = useState(true)
  const onRun = async () => {
    setRunning(true);
    await sheetService.runScript(value.replace('\n', ''));
    setRunning(false);
  }
  const onEdit = () => {
    // setValue(script);
    const plg = plugins.find(p => p.action == 'coder');
    plg.code = script;
    setPlugin(plg)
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

          </div>
        </div>
      </CardContent>
      <CardActions>
        <IconButton
          loading={running}
          // title={`Run code`}
          onClick={onRun}
          className='ml-0 mt-2 mx-2'
          icon={Play}
        >
          {
            running && 'Running'
          }
          {
            !running && 'Run Code'
          }
        </IconButton>
        <IconButton
          onClick={onEdit}
          className='ml-0 mt-2 mx-2'
          icon={Edit}
        >
          Edit
        </IconButton>
      </CardActions>
    </Card>
  );
}
