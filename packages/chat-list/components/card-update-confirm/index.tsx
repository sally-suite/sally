import React, { useEffect } from 'react';
import { Card, CardContent, CardTitle, CardActions } from '@chatui/core';
import Button from '../button';
import sheetApi from '@api/sheet';

export interface ICardUpdateConfirmProps {
  data: string[][];
  onUpdate: () => void;
  onCancel: () => void;
}

export default React.memo(function CardSelectRange(
  props: ICardUpdateConfirmProps
) {
  const { data, onUpdate, onCancel } = props;

  const onOk = async () => {
    await sheetApi.setValues(data);
    onUpdate?.();
  };
  const handleCancel = () => {
    onCancel?.();
  };

  return (
    <Card size="xl" className="w-card">
      <CardTitle>Confirm and update to Sheet</CardTitle>
      <CardContent className="flex flex-col justify-center items-center overflow-hidden">
        <div className="markdown">
          <p>
            This is the result of the editing, if you confirm that there are no
            problems, click Ok to update to the Sheet{' '}
          </p>
          <div className=" overflow-auto max-h-52">
            <table>
              {data.map((row, index) => {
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
        </div>
      </CardContent>
      <CardActions>
        <Button action="select-range" color="primary" onClick={onOk}>
          Ok
        </Button>
        <Button action="select-range" onClick={handleCancel}>
          Cancel
        </Button>
      </CardActions>
    </Card>
  );
});
