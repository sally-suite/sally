import React, { useEffect, useRef, useState } from 'react';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';
import slideApi from '@api/slide';
import emailApi from '@api/email';
import colors, { themes } from 'chat-list/data/templates/colors';
import Modal from 'chat-list/components/modal';
import useChatState from 'chat-list/hook/useChatState';
import { Grid3X3, ListEnd, Palette, Sheet, Layers3, Copy, Check } from 'lucide-react';
import IconButton from '../icon-button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import XLSX from 'xlsx';
import { ITableOption } from 'chat-list/types/api/sheet';
import { copyByClipboard } from 'chat-list/utils';
import { htmlToMarkdown } from 'chat-list/utils/html-to-latex';

interface ITableProps {
  className?: string;
  children?: React.ReactNode;
  showMenu?: boolean;
  showScroll?: boolean;
}

export default React.memo(function Table({
  className,
  children,
  showMenu = true,
  showScroll = true,
  ...props
}: ITableProps) {
  const [colorIndex, setColor] = useState(0);
  const [open, setOpen] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  const { docType } = useChatState();
  const { t } = useTranslation();
  const [copyOk, setCopyOk] = React.useState(false);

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

  const setTableStyle = ({
    headerRowColor,
    firstRowColor,
    secondRowColor,
    footerRowColor,
    headerFontColor,
  }: ITableOption) => {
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
  const setThreeLineTable = () => {
    const tb = table.current;

    // 清除所有边框，设置基础样式
    tb.style.borderCollapse = 'collapse';
    tb.style.width = '100%';
    tb.style.backgroundColor = 'transparent';

    // 处理表头 (thead)
    const thead = tb.tHead;
    if (thead) {
      let haveHeader = false;

      for (let i = 0; i < thead.rows.length; i++) {
        const row = thead.rows[i];

        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];

          // 清除所有边框
          cell.style.border = 'none';

          // 第一行添加顶部边框（第一条线）
          if (i === 0) {
            cell.style.borderTop = '1px solid #000';
          }

          // 最后一行添加底部边框（第二条线）
          if (i === thead.rows.length - 1) {
            cell.style.borderBottom = '1px solid #000';
          }

          // 表头样式
          cell.style.fontWeight = 'bold';
          cell.style.backgroundColor = 'transparent';
          cell.style.padding = '8px 12px';
          cell.style.textAlign = 'center';
          cell.style.color = '#000';
          if (cell.innerText.trim()) {
            haveHeader = true;
          }
        }
      }

      // 如果没有表头内容，隐藏表头
      if (!haveHeader) {
        thead.style.display = 'none';
      }
    }

    // 处理表体 (tbody)
    const tbody = tb.tBodies[0];
    if (tbody) {
      for (let i = 0; i < tbody.rows.length; i++) {
        const row = tbody.rows[i];
        row.style.border = 'none'
        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];

          // 清除所有边框
          cell.style.border = 'none';

          // 表体样式
          cell.style.backgroundColor = 'transparent';
          cell.style.padding = '6px 12px';
          cell.style.color = '#000';

          // 最后一行添加底部边框（第三条线）
          if (i === tbody.rows.length - 1) {
            cell.style.borderBottom = '1px solid #000';
          }
        }
      }
    }

    // 处理表脚 (tfoot)
    const tfoot = tb.tFoot;
    if (tfoot) {
      for (let i = 0; i < tfoot.rows.length; i++) {
        const row = tfoot.rows[i];

        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];

          // 清除所有边框
          cell.style.border = 'none';

          // 表脚样式
          cell.style.backgroundColor = 'transparent';
          cell.style.padding = '6px 12px';

          // 最后一行添加底部边框（第三条线）
          if (i === tfoot.rows.length - 1) {
            cell.style.borderBottom = '1px solid #000';
          }
        }
      }
    }
  };

  const onInsert = async () => {
    if (colorIndex === 0) {
      const mark = htmlToMarkdown(table.current.outerHTML);
      await docApi.insertText(mark);
    } else {
      const theme = themes[colorIndex];
      let api: any = docApi;
      if (docType === 'doc') {
        api = docApi;
      } else if (docType == 'slide') {
        api = slideApi;
      } else if (docType == 'email') {
        api = emailApi;
      } else if (docType == 'sheet') {
        api = sheetApi;
      }
      await api.insertTable(convertToArray(), {
        theme,
        ...colors[colorIndex],
      });
    }

  };
  const onNewsheet = async () => {
    const theme = themes[colorIndex];
    await sheetApi.initSheet('Sheet', [], { active: true });
    await sheetApi.insertTable(convertToArray(), {
      theme,
      ...colors[colorIndex],
    });
  };
  const onAppend = async () => {
    await sheetApi.appendRows(convertToArray(false));
  };
  const onSelectTheme = (index: number) => {
    setColor(index);
    if (index === 0) {
      setThreeLineTable();
    } else {
      const config = colors[index];
      setTableStyle(config);
    }

    setOpen(false);
  };
  const handleClose = () => {
    setOpen(false);
  };
  const downLoadExcel = async () => {
    const ws = XLSX.utils.table_to_sheet(table.current);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    XLSX.writeFile(wb, "SheetJS.xlsx");
  };
  const copyTable = async () => {
    setCopyOk(true);
    copyByClipboard('', table.current.outerHTML);
    setTimeout(() => {
      setCopyOk(false);
    }, 1000);
  };

  useEffect(() => {
    setThreeLineTable();
  }, []);

  if (!showMenu) {
    return (
      <div className={cn("w-full", showScroll ? "overflow-auto" : "")}
      >
        <table ref={table} className={className} {...props}>
          {children}
        </table>
      </div>
    );
  }
  return (
    <>
      <div
        className={cn("w-full", showScroll ? "overflow-auto" : "")}
      >
        <table ref={table} className={className} {...props}>
          {children}
        </table>
      </div>
      <div className="flex flex-row mb-2 w-full text-sm justify-start">
        <IconButton
          title={t('common.table.set_style_tip')}
          className={cn([
            ` w-auto px-1 py-3 shrink-0 text-[${colors[colorIndex].headerRowColor}] `,
          ])}
          style={{
            color: colors[colorIndex].headerRowColor
          }}
          onClick={() => setOpen(true)}
          icon={<Palette size={14} style={{ color: colors[colorIndex].headerRowColor }} />}
        >
          {t('common.table.set_style')}
        </IconButton>
        {
          (docType === 'doc' || docType === 'sheet' || docType == 'email') && (
            <>
              {/* <IconButton
                title={t('common.table.set_style_tip')}
                className={cn([
                  ` w-auto px-1 py-3 shrink-0 text-[${colors[colorIndex].headerRowColor}] `,
                ])}
                style={{
                  color: colors[colorIndex].headerRowColor
                }}
                onClick={() => setOpen(true)}
                icon={<Palette size={14} style={{ color: colors[colorIndex].headerRowColor }} />}
              >
                {t('common.table.set_style')}
              </IconButton> */}
              <IconButton
                title={t('common.table.insert_tip')}
                className=' w-auto ml-1 px-1 py-3 shrink-0'
                onClick={onInsert}
                icon={Sheet}
              >
                {t('common.table.insert')}
              </IconButton>
            </>
          )
        }
        {
          docType === 'sheet' && (
            <>
              <IconButton
                title={t('common.table.new_sheet_tip')}
                className=' w-auto ml-1 px-1 py-3 shrink-0 '
                onClick={onNewsheet}
                icon={Layers3}
              >
                {t('common.table.new_sheet')}
              </IconButton>
              <IconButton
                title={t('common.table.append_tip')}
                className=' w-auto ml-1 px-1 py-3 shrink-0'
                onClick={onAppend}
                icon={ListEnd}
              >
                {t('common.table.append')}
              </IconButton>
            </>
          )
        }
        {
          (docType === 'chat' || docType == 'side') && (
            <IconButton
              className=' w-auto ml-1 px-1 py-3 shrink-0'
              onClick={downLoadExcel}
              icon={Grid3X3}
            >
              {t('common.download')}
            </IconButton>
          )
        }
        {
          (docType === 'chat' || docType == 'side' || docType == 'slide' || docType == 'email') && (
            <IconButton
              className=' w-auto ml-1 px-1 py-3 shrink-0'
              onClick={copyTable}
              icon={copyOk ? Check : Copy}
            >
              {t('common.copy')}
            </IconButton>
          )
        }

      </div>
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
              if (index === 0) {
                return (
                  <div
                    className={`m-1 h-12 border-t border-b cursor-pointer border-black`}
                    key={index}
                    onClick={onSelectTheme.bind(null, index)}
                  >
                    <div
                      className=" h-1/4 border-b border-black"
                    ></div>
                    <div
                      className=" h-1/4 "
                    ></div>
                    <div
                      className="h-1/4 "
                    ></div>
                    <div
                      className=" h-1/4 "
                    ></div>
                  </div>
                )
              }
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
});
