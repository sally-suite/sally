import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardTitle, CardActions, Input } from '@chatui/core';
import Button from '../button';
import sheetApi from '@api/sheet';
import { setCodeEditValue } from 'chat-list/local/session';
import useChatState from 'chat-list/hook/useChatState'
// import Markdown from '../markdown';
export interface ICardCodeEditProps {
  code: string;
  data: string[][];
  onUpdate: () => void;
  onError: (error: Error) => void;
  onCancel: () => void;
}

export function CardCodeEdit(props: ICardCodeEditProps) {
  const { code, data, onUpdate, onError, onCancel } = props;
  const chatState = useChatState();
  const [jsCode, setJsCode] = useState(code);
  const [result, setResult] = useState<string[][]>([]);
  const onOk = async () => {
    await sheetApi.setValues(result);
    onUpdate();
  };
  const initFunc = (code: string) => {
    const fun = eval(`(function() {${code}; \n return handleSheetData;})`);
    return fun();
  };
  // const onCodeChange = (val: string) => {
  //   setJsCode(val);
  // };
  const onExcute = () => {
    try {
      const fun = initFunc(jsCode);
      const copy = JSON.parse(JSON.stringify(data));
      const result = fun(copy);
      setResult(result);
    } catch (err) {
      onError && onError(err);
    }
  };
  const onOpenInWindow = async () => {
    setCodeEditValue({ data, code: jsCode });
    console.log('chatState.platform', chatState.platform);
    if (chatState.platform === 'google') {
      await sheetApi.showModalDialog(
        'html/code-edit',
        'Edit Function'
      );
    } else {
      await sheetApi.showModalDialog(
        'html/code-edit',
        'Edit Function',
        700,
        600,
        async (event: { type: string; data: any }) => {
          if (event.type === 'save') {
            await sheetApi.setValues(event.data);
          }
        }
      );
    }

  };
  const handleCancel = () => {
    onCancel?.();
  };
  useEffect(() => {
    onExcute();
  }, []);
  return (
    <Card size="xl" className="w-card">
      <CardTitle>Confirm and update to Sheet</CardTitle>
      <CardContent className="markdown flex flex-col justify-center overflow-hidden">
        {/* <label className="label">Function:</label>
        <Markdown className=" max-h-80 overflow-auto">
          {'```\n' + jsCode + '\n```'}
        </Markdown> */}
        {/* <div className="flex flex-row justify-end py-2">
          <Button
            action="edit-function"
            color="primary"
            onClick={onOpenInWindow}
            title="Click to open new window to edit function."
          >
            Edit In Window
          </Button>
        </div> */}
        <label className="label">Preview:</label>
        <div className=" overflow-auto max-h-52">
          <table>
            {result.map((row, index) => {
              return (
                <tr key={index} className="border-b border-gray-200">
                  {row.map((cell, cellIndex) => {
                    return (
                      <td
                        key={cellIndex}
                        className="px-2 py-1 border-b border-gray-200"
                      >
                        {cell}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </table>
        </div>

        <p>
          This is the result of the editing, if you confirm that there are no
          problems, click Ok to update to the Sheet{' '}
        </p>
      </CardContent>
      <CardActions>
        <Button
          action="edit-ok"
          color="primary"
          title="Insert table to Sheet."
          onClick={onOk}
        >
          Ok
        </Button>
        <Button
          action="edit-function"
          color="primary"
          onClick={onOpenInWindow}
          title="Click to open new window to edit function."
        >
          Edit Function
        </Button>
        <Button
          action="edit-cancel"
          title="Reslect range"
          onClick={handleCancel}
        >
          Cancel
        </Button>
      </CardActions>
    </Card>
  );
}

export default React.memo(CardCodeEdit);
