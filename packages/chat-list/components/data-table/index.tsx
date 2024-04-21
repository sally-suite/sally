import { numberToLetter } from 'chat-list/utils';
import React, { useEffect, useRef, useState } from 'react';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';

import colors, { themes } from 'chat-list/data/templates/colors';
import Modal from 'chat-list/components/modal'
import useChatState from 'chat-list/hook/useChatState';
import { ListEnd, Palette, Sheet } from 'lucide-react';
import IconButton from '../icon-button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next'

interface IPreviewProps {
  data: string[][];
  className?: string;
  children?: React.ReactNode;
  showMenu?: boolean;
}
export default function Preview(props: IPreviewProps) {
  const {
    data,
    className,
    showMenu = true,
  } = props;
  if (!data || data.length == 0) return null;
  const [colorIndex, setColor] = useState(0);
  const [open, setOpen] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  const { docType } = useChatState();
  const [tableStyle, setTableStyle] = useState({
    headerRowColor: '',
    firstRowColor: '',
    secondRowColor: '',
    footerRowColor: '',
    headerFontColor: '',
  })
  const { t } = useTranslation();
  const renderHead = (row: any[], index: number) => {
    const {
      headerRowColor,
      firstRowColor,
      secondRowColor,
      footerRowColor,
      headerFontColor,
    } = tableStyle;
    const cells = [];
    // 行内使用for循环渲染每个单元格
    for (let cellIndex = 0; cellIndex < row.length; cellIndex++) {
      cells.push(
        <td
          key={cellIndex}
          className="px-2 py-1 border font-bold border-[#e0e0e0] "
          style={{
            backgroundColor: headerRowColor,
            color: headerFontColor
          }}
        >
          {row[cellIndex]}
        </td>
      );
    }

    return (
      <tr key={index} className="border-b border-[#e0e0e0]">
        <td
          key={-1}
          className="px-2 py-1 border border-[#e0e0e0] bg-[#f5f5f5]"
          style={{
            width: 26,
            padding: 0,
            textAlign: 'center',
          }}
        >
          {index + 1}
        </td>
        {cells}
      </tr>
    );
  }
  const renderRow = (row: any[], index: number) => {
    const {
      headerRowColor,
      firstRowColor,
      secondRowColor,
      footerRowColor,
      headerFontColor,
    } = tableStyle;
    const cells = [];
    // 行内使用for循环渲染每个单元格
    for (let cellIndex = 0; cellIndex < row.length; cellIndex++) {
      cells.push(
        <td
          key={cellIndex}
          className="px-2 py-1 border border-[#e0e0e0] "
          style={{
            backgroundColor: index % 2 == 0 ? firstRowColor : secondRowColor
          }}
        >
          {row[cellIndex]}
        </td>
      );
    }

    return (
      <tr key={index} className="border-b border-[#e0e0e0]">
        <td
          key={-1}
          className="px-2 py-1 border border-[#e0e0e0] bg-[#f5f5f5]"
          style={{
            width: 26,
            padding: 0,
            textAlign: 'center',
          }}
        >
          {index + 1}
        </td>
        {cells}
      </tr>
    );
  };

  const convertToArray = (withHeader = true) => {
    const tb = table.current;
    const data = [];
    const start = withHeader ? 0 : 1;
    for (let i = start; i < tb.rows.length; i++) {
      const row = tb.rows[i];
      const cells = [];
      for (let j = 0; j < row.cells.length; j++) {
        cells.push(row.cells[j].innerText);
      }
      data.push(cells);
    }
    return data;
  };

  const setTableStyle1 = ({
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
      let haveHeader = false;
      for (let i = 0; i < thead.rows.length; i++) {
        const row = thead.rows[i];

        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];
          cell.style.border = '1px solid #cccccc';
          cell.style.fontWeight = 'bold';
          cell.style.backgroundColor = headerRowColor;
          cell.style.color = headerFontColor;
          if (cell.innerText) {
            haveHeader = true;
          }
        }
      }
      if (!haveHeader) {
        thead.style.display = 'none';
      }
    }
    const tbody = tb.tBodies[0];
    if (tbody) {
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
    }

    const tfoot = tb.tFoot;
    if (tfoot) {
      for (let i = 0; i < tfoot.rows.length; i++) {
        const row = tfoot.rows[i];
        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];
          cell.style.border = '1px solid #cccccc';
          cell.style.backgroundColor = footerRowColor;
        }
      }
    }
  };

  const onInsert = async () => {
    const theme = themes[colorIndex];
    let api: any = sheetApi;
    if (docType === 'doc') {
      api = docApi;
    }
    await api.insertTable(data, {
      theme,
      ...colors[colorIndex],
    });
  };
  const onAppend = async () => {
    await sheetApi.appendRows(data)
  }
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
    <>
      <div className="w-full overflow-auto max-h-52">
        <table ref={table} className={cn('w-full', className)} >
          <tbody>
            <tr>
              <td
                key={-1}
                className="py-1 border border-[#e0e0e0] bg-[#f5f5f5] "
                style={{
                  height: 26,
                  width: 26,
                  textAlign: 'center',
                  margin: 0,
                  padding: 0,
                }}
              ></td>
              {data[0].map((cell, cellIndex) => {
                return (
                  <td
                    key={cellIndex}
                    className="py-1 border border-[#e0e0e0] bg-[#f5f5f5] "
                    style={{
                      height: 16,
                      margin: 0,
                      padding: 0,
                      textAlign: 'center',
                    }}
                  >
                    {numberToLetter(cellIndex + 1)}
                  </td>
                );
              })}
            </tr>
            {data?.map((row, index) => {
              if (index === 0) {
                return renderHead(row, index)
              }
              return (
                renderRow(row, index)
              );
            })}
          </tbody>
        </table>
      </div>
      {
        docType != 'chat' && (
          <div className="flex flex-row mb-2 mt-1 w-full text-sm justify-start">
            <IconButton
              title={t('common.table.set_style_tip')}
              className={cn([
                ` w-auto px-1 py-3 text-[${colors[colorIndex].headerRowColor}] `,
              ])}
              style={{
                color: colors[colorIndex].headerRowColor
              }}
              onClick={() => setOpen(true)}
              icon={<Palette size={14} style={{ color: colors[colorIndex].headerRowColor }} />}
            >
              {t('common.table.set_style')}
            </IconButton>
            <IconButton
              title={t('common.table.insert_tip')}
              className=' w-auto ml-1 px-1 py-3 '
              onClick={onInsert}
              icon={Sheet}
            >
              {t('common.table.insert')}
            </IconButton>
            <IconButton
              title={t('common.table.append_tip')}
              className=' w-auto ml-1 px-1 py-3 '
              onClick={onAppend}
              icon={ListEnd}
            >
              {t('common.table.append')}
            </IconButton>
          </div>
        )
      }

      <Modal
        open={open}
        title="Table Style"
        showClose={true}
        onClose={handleClose}
        showConfirm={false}
      // actions={[
      //   {
      //     label: 'Ok',
      //     color: 'primary',
      //     onClick: handleOk,
      //   },
      // ]}
      >
        <div className=" grid grid-cols-4">
          {colors.map(
            (
              { headerRowColor, firstRowColor, secondRowColor, footerRowColor },
              index
            ) => {
              return (
                <div
                  className={`m-1 h-12 border-2 border-black-50 hover:border-primary cursor-pointer ${colorIndex === index ? 'border-primary' : ''
                    }`}
                  key={index}
                  onClick={onSelectTheme.bind(null, index)}
                >
                  <div
                    className=" h-1/4 "
                    style={{ backgroundColor: headerRowColor }}
                  ></div>
                  <div
                    className=" h-1/4 "
                    style={{ backgroundColor: firstRowColor }}
                  ></div>
                  <div
                    className="h-1/4 "
                    style={{ backgroundColor: secondRowColor }}
                  ></div>
                  <div
                    className=" h-1/4 "
                    style={{ backgroundColor: footerRowColor }}
                  ></div>
                </div>
              );
            }
          )}
        </div>
      </Modal>
    </>

  );
}
