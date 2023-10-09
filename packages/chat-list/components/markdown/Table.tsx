import Button from 'chat-list/components/button';
import React, { useEffect, useRef, useState } from 'react';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';

import colors, { themes } from 'chat-list/data/templates/colors';
import { Modal } from '@chatui/core';
import useChatState from 'chat-list/hook/useChatState';
interface ITableProps {
  className?: string;
  children?: React.ReactNode;
}

export default React.memo(function Table({
  className,
  children,
  ...props
}: ITableProps) {
  const [colorIndex, setColor] = useState(0);
  const [open, setOpen] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  const chatState = useChatState();
  const convertToArray = () => {
    const tb = table.current;
    const data = [];

    for (let i = 0; i < tb.rows.length; i++) {
      const row = tb.rows[i];
      const cells = [];
      for (let j = 0; j < row.cells.length; j++) {
        cells.push(row.cells[j].innerText);
      }
      data.push(cells);
    }
    return data;
  };

  const setTableStyle = ({
    headerRowColor,
    firstRowColor,
    secondRowColor,
    footerRowColor,
    headerFontColor,
  }: {
    headerRowColor: string;
    firstRowColor: string;
    secondRowColor: string;
    footerRowColor: string;
    headerFontColor: string;
  }) => {
    const tb = table.current;
    const thead = tb.tHead;
    if (thead) {
      for (let i = 0; i < thead.rows.length; i++) {
        const row = thead.rows[i];
        row.style.backgroundColor = headerRowColor;
        row.style.color = headerFontColor;
        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];
          cell.style.border = '1px solid #cccccc';
          cell.style.fontWeight = 'bold';
        }
      }
    }
    const tbody = tb.tBodies[0];
    for (let i = 0; i < tbody.rows.length; i++) {
      const row = tbody.rows[i];
      for (let j = 0; j < row.cells.length; j++) {
        const cell = row.cells[j];
        cell.style.border = '1px solid #cccccc';
        cell.style.color = '#586e75';
        cell.style.padding = '5px';
        if (i % 2 == 0) {
          cell.style.backgroundColor = secondRowColor;
        } else {
          cell.style.backgroundColor = firstRowColor;
        }
      }
    }
    const tfoot = tb.tFoot;
    if (tfoot) {
      for (let i = 0; i < tfoot.rows.length; i++) {
        const row = tfoot.rows[i];
        row.style.backgroundColor = footerRowColor;
        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];
          cell.style.border = '1px solid #cccccc';
        }
      }
    }
  };

  const onInsert = async () => {
    const theme = themes[colorIndex];
    let api: any = sheetApi;
    if (chatState.docType === 'doc') {
      api = docApi;
    }
    await api.insertTable(convertToArray(), {
      theme,
      ...colors[colorIndex],
    });
  };
  const onSelectTheme = (index: number) => {
    setColor(index);
    const config = colors[index];
    setTableStyle(config);
    setOpen(false);
  };
  const handleClose = () => {
    setOpen(false);
  };
  useEffect(() => {
    setTableStyle(colors[0]);
  }, []);
  return (
    <div>
      <div className="w-full overflow-auto max-h-52">
        <table ref={table} className={className} {...props}>
          {children}
        </table>
      </div>

      <div className="flex flex-row my-2 w-full justify-between">
        <Button
          icon={'hexagon'}
          style={{ color: colors[colorIndex].headerRowColor }}
          action="copy-table"
          size="sm"
          onClick={() => setOpen(true)}
        >
          Style
        </Button>
        <Button icon="file" action="insert-table" size="sm" onClick={onInsert}>
          Insert
        </Button>
      </div>

      <Modal
        active={open}
        title="Table Style"
        showClose={true}
        onClose={handleClose}
        // actions={[
        //   {
        //     label: 'Ok',
        //     color: 'primary',
        //     onClick: handleOk,
        //   },
        // ]}
      >
        <div className="flex flex-row flex-wrap">
          {colors.map(
            (
              { headerRowColor, firstRowColor, secondRowColor, footerRowColor },
              index
            ) => {
              return (
                <div
                  className={`m-1 h-12 border-2 border-black-50 hover:border-primary cursor-pointer ${
                    colorIndex === index ? 'border-primary' : ''
                  }`}
                  key={index}
                  onClick={onSelectTheme.bind(null, index)}
                >
                  <div
                    className=" w-12 h-1/4 "
                    style={{ backgroundColor: headerRowColor }}
                  ></div>
                  <div
                    className=" w-12 h-1/4 "
                    style={{ backgroundColor: firstRowColor }}
                  ></div>
                  <div
                    className=" w-12 h-1/4 "
                    style={{ backgroundColor: secondRowColor }}
                  ></div>
                  <div
                    className=" w-12 h-1/4 "
                    style={{ backgroundColor: footerRowColor }}
                  ></div>
                </div>
              );
            }
          )}
        </div>
      </Modal>
    </div>
  );
});
