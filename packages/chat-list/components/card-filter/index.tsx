import React, { useState } from 'react';
import { Card, CardContent, CardTitle, CardActions } from '@chatui/core';
import Button from '../button';
import sheetService from '@api/sheet';
import { colors } from 'chat-list/data/templates/colors';

interface ICardFilterProps {
  rows: { row: number, data: any }[];
  color: string;
}

export default function CardFilter(props: ICardFilterProps) {
  const { rows, color } = props;
  const [colorIndex, setColor] = useState(0);

  const hightLightRow = async () => {
    // const theme = themes[colorIndex];
    const rowNums = rows.map(p => p.row);
    await sheetService.highlightRowsWithColor(rowNums, colors[colorIndex]);
  };
  const onSelectTheme = (index: number) => {
    setColor(index);
  };
  return (
    <Card size="xl" className=" w-card">
      <CardTitle>Filter Sheet</CardTitle>
      <CardContent className=" flex flex-row flex-wrap justify-center">
        {colors.map(
          (
            color,
            index
          ) => {
            return (
              <div
                className={`m-1 h-12 w-1/4 border-2 border-black-50 hover:border-primary cursor-pointer ${colorIndex === index ? 'border-primary' : ''
                  }`}
                key={index}
                onClick={onSelectTheme.bind(null, index)}
                style={{
                  backgroundColor: color
                }}
              >
                {color}
              </div>
            );
          }
        )}
      </CardContent>
      <CardActions>
        <Button action="create" color="primary" onClick={hightLightRow}>
          Ok
        </Button>
      </CardActions>
    </Card>
  );
}
