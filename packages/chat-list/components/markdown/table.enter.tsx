import React, { useEffect, useRef, useState } from 'react';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';
import slideApi from '@api/slide';
import emailApi from '@api/email';
import { ITableOption } from 'chat-list/types/api/sheet';
import Modal from 'chat-list/components/modal';
import useChatState from 'chat-list/hook/useChatState';
import { Grid3X3, ListEnd, Palette, Sheet, Layers3, Copy, Check } from 'lucide-react';
import IconButton from '../icon-button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import XLSX from 'xlsx';
import { copyByClipboard } from 'chat-list/utils';
import { htmlToMarkdown } from 'chat-list/utils/html-to-latex';
import { TableStyleSelector } from '../word-style-config/TableSelector';
import { WordStyleConfig } from 'chat-list/types/word-style';
import { getStyleConfig, WORD_STYLE_CONFIG_KEY } from 'chat-list/config/word-style';
import i18n from 'chat-list/locales/i18n';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { TABLE_PRESETS } from 'chat-list/types/table-styles';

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
  const [selectedStyle, setSelectedStyle] = useState('THREE_LINE');
  const { value: wordStyleConfig, setValue: setWordStyleConfig } = useLocalStore<WordStyleConfig>(WORD_STYLE_CONFIG_KEY, null)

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

  const getBorderStyle = (border: any) => {
    if (!border || border.type === 'nil') return 'none';

    // 对于double类型，使用固定的3px宽度以确保双线效果可见
    const width = border.type === 'double'
      ? '3px'
      : (border.size ? `${border.size / 8}px` : '1px');
    const color = border.color ? `#${border.color}` : '#000000';
    const type = border.type === 'double' ? 'double' : 'solid';

    return `${width} ${type} ${color}`;
  };

  // 将表格内"文字级别"元素（行内 code、mark、span 等）的背景色设为
  // 与其所在单元格(td/th)相同的背景色，使文字与单元格融为一体；
  // 单元格自身的背景色保持不变。
  const matchTextBackgroundToCell = () => {
    const tb = table.current;
    if (!tb) return;

    // 表格结构元素，其背景色应保留（这是"单元格背景色"）
    const structural = ['TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD', 'COLGROUP', 'COL', 'CAPTION'];
    const elements = tb.querySelectorAll('*');
    elements.forEach((el) => {
      if (structural.includes(el.tagName)) {
        return;
      }
      const cell = (el as HTMLElement).closest('th, td') as HTMLElement | null;
      const bg = cell ? cell.style.backgroundColor : 'transparent';
      (el as HTMLElement).style.backgroundColor = bg;
    });
  };

  const applyPresetStyle = (presetKey: string) => {
    // @ts-ignore
    const preset = TABLE_PRESETS[presetKey] || TABLE_PRESETS.THREE_LINE;
    const tb = table.current;
    if (!tb) return;

    const isDark = document.documentElement.classList.contains('dark');

    // Apply global table styles
    tb.style.borderCollapse = 'collapse';
    tb.style.width = '100%';
    tb.style.backgroundColor = 'transparent';
    if (isDark) {
      tb.style.border = '1px solid #475569';
    } else if (preset.borders.outer) {
      tb.style.border = getBorderStyle(preset.borders.outer);
    } else {
      tb.style.border = 'none';
    }

    // Handle header (thead)
    const thead = tb.tHead;
    if (thead) {
      let haveHeader = false;
      const headerStyle = preset.cells.header;

      for (let i = 0; i < thead.rows.length; i++) {
        const row = thead.rows[i];
        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];
          if (cell.innerText.trim()) {
            haveHeader = true;
          }

          // Reset styles
          cell.style.border = 'none';

          if (isDark) {
            // Dark mode header styles
            cell.style.backgroundColor = '#334155';
            cell.style.color = '#f1f5f9';
            cell.style.fontWeight = headerStyle?.bold ? 'bold' : 'normal';
            cell.style.padding = '8px 12px';
            cell.style.textAlign = 'center';

            const darkBorder = '1px solid #475569';
            cell.style.borderTop = darkBorder;
            cell.style.borderBottom = darkBorder;
            cell.style.borderLeft = darkBorder;
            cell.style.borderRight = darkBorder;
          } else {
            // Apply font styles
            cell.style.backgroundColor = headerStyle?.backgroundColor ? `#${headerStyle.backgroundColor}` : 'transparent';
            cell.style.color = headerStyle?.fontColor ? `#${headerStyle.fontColor}` : '#000000';
            cell.style.fontWeight = headerStyle?.bold ? 'bold' : 'normal';
            cell.style.padding = '8px 12px';
            cell.style.textAlign = 'center';

            // Apply borders
            // Top border
            if (i === 0) {
              cell.style.borderTop = getBorderStyle(preset.borders.headerTop || preset.borders.outer);
            } else if (preset.borders.innerHorizontal) {
              cell.style.borderTop = getBorderStyle(preset.borders.innerHorizontal);
            }

            // Bottom border
            if (i === thead.rows.length - 1) {
              cell.style.borderBottom = getBorderStyle(preset.borders.headerBottom);
            } else if (preset.borders.innerHorizontal) {
              cell.style.borderBottom = getBorderStyle(preset.borders.innerHorizontal);
            }

            // Vertical borders
            if (j === 0) {
              cell.style.borderLeft = preset.borders.outer ? getBorderStyle(preset.borders.outer) : 'none';
            } else if (preset.borders.innerVertical) {
              cell.style.borderLeft = getBorderStyle(preset.borders.innerVertical);
            }

            if (j === row.cells.length - 1) {
              cell.style.borderRight = preset.borders.outer ? getBorderStyle(preset.borders.outer) : 'none';
            } else if (preset.borders.innerVertical) {
              cell.style.borderRight = getBorderStyle(preset.borders.innerVertical);
            }
          }
        }
      }

      if (!haveHeader) {
        thead.style.display = 'none';
      }
    }

    // Handle body (tbody)
    const tbody = tb.tBodies[0];
    if (tbody) {
      const dataRows = preset.cells.dataRows;
      for (let i = 0; i < tbody.rows.length; i++) {
        const row = tbody.rows[i];
        // Determine row style
        let rowStyle;
        if (dataRows?.odd && dataRows?.even) {
          rowStyle = i % 2 === 0 ? dataRows.odd : dataRows.even;
        } else {
          rowStyle = dataRows?.default;
        }

        row.style.border = 'none';

        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];
          cell.style.border = 'none';
          cell.style.padding = '6px 12px';
          cell.style.fontWeight = 'normal';

          if (isDark) {
            // Dark mode body styles
            cell.style.color = '#e2e8f0';
            cell.style.backgroundColor = i % 2 === 0 ? '#1e293b' : '#0f172a';

            const darkBorder = '1px solid #475569';
            cell.style.borderTop = darkBorder;
            cell.style.borderBottom = darkBorder;
            cell.style.borderLeft = darkBorder;
            cell.style.borderRight = darkBorder;
          } else {
            // Apply font styles
            cell.style.backgroundColor = rowStyle?.backgroundColor ? `#${rowStyle.backgroundColor}` : 'transparent';
            cell.style.color = rowStyle?.fontColor ? `#${rowStyle.fontColor}` : '#000000';

            // Apply borders
            // Top border (if not first row, handle inner horizontal)
            if (i > 0 && preset.borders.innerHorizontal) {
              cell.style.borderTop = getBorderStyle(preset.borders.innerHorizontal);
            }

            // Bottom border
            if (i === tbody.rows.length - 1) {
              cell.style.borderBottom = getBorderStyle(preset.borders.tableBottom);
            } else if (preset.borders.innerHorizontal) {
              cell.style.borderBottom = getBorderStyle(preset.borders.innerHorizontal);
            }

            // Vertical borders
            if (j === 0) {
              cell.style.borderLeft = preset.borders.outer ? getBorderStyle(preset.borders.outer) : 'none';
            } else if (preset.borders.innerVertical) {
              cell.style.borderLeft = getBorderStyle(preset.borders.innerVertical);
            }

            if (j === row.cells.length - 1) {
              cell.style.borderRight = preset.borders.outer ? getBorderStyle(preset.borders.outer) : 'none';
            } else if (preset.borders.innerVertical) {
              cell.style.borderRight = getBorderStyle(preset.borders.innerVertical);
            }
          }
        }
      }
    }

    // Handle footer (tfoot)
    const tfoot = tb.tFoot;
    if (tfoot) {
      for (let i = 0; i < tfoot.rows.length; i++) {
        const row = tfoot.rows[i];
        for (let j = 0; j < row.cells.length; j++) {
          const cell = row.cells[j];
          cell.style.border = 'none';
          cell.style.padding = '6px 12px';

          if (isDark) {
            cell.style.backgroundColor = '#1e293b';
            cell.style.color = '#e2e8f0';
            const darkBorder = '1px solid #475569';
            cell.style.borderBottom = darkBorder;
            cell.style.borderLeft = darkBorder;
            cell.style.borderRight = darkBorder;
            if (i === 0) {
              cell.style.borderTop = darkBorder;
            }
          } else {
            cell.style.backgroundColor = 'transparent';
            // Minimal formatting for footer if needed, or follow checking if preset has footer styles (rare in the provided list)
            // For now just clear borders or apply bottom table border if it's the very last thing
            if (i === tfoot.rows.length - 1) {
              cell.style.borderBottom = getBorderStyle(preset.borders.tableBottom);
            }
          }
        }
      }
    }

    // 最后将单元格内部"文字级别"元素的背景色设为与单元格一致，保留单元格背景色
    matchTextBackgroundToCell();
  };

  const getTableOption = (): ITableOption => {
    // @ts-ignore
    const preset = TABLE_PRESETS[selectedStyle] || TABLE_PRESETS.THREE_LINE;

    // Map preset styles to ITableOption structure
    const headerRowColor = preset.cells.header.backgroundColor !== 'transparent' && preset.cells.header.backgroundColor ? '#' + preset.cells.header.backgroundColor : '#ffffff';
    const headerFontColor = preset.cells.header.fontColor ? '#' + preset.cells.header.fontColor : '#000000';

    let firstRowColor = '#ffffff';
    let secondRowColor = '#ffffff';

    if (preset.cells.dataRows.default) {
      firstRowColor = preset.cells.dataRows.default.backgroundColor ? '#' + preset.cells.dataRows.default.backgroundColor : '#ffffff';
      secondRowColor = firstRowColor;
    } else if (preset.cells.dataRows.odd) {
      firstRowColor = preset.cells.dataRows.odd.backgroundColor ? '#' + preset.cells.dataRows.odd.backgroundColor : '#ffffff';
      secondRowColor = preset.cells.dataRows.even?.backgroundColor ? '#' + preset.cells.dataRows.even.backgroundColor : '#ffffff';
    }

    return {
      theme: 'TableStyleMedium2', // This is a default theme name, actual colors are overridden below
      headerRowColor,
      headerFontColor,
      firstRowColor,
      secondRowColor,
      footerRowColor: '#ffffff',
    };
  };

  const onInsert = async () => {
    if (docType === 'sheet') {
      await sheetApi.insertTable(convertToArray(), getTableOption());
      return;
    }
    if (docType === 'slide') {
      await slideApi.insertTable(convertToArray(), getTableOption());
      return;
    }
    if (docType === 'email') {
      await emailApi.insertTable(convertToArray(), getTableOption());
      return;
    }
    // doc: always use text insertion to support custom styles via HTML/Markdown conversion
    // This assumes htmlToMarkdown or the insertion process respects the inline styles we've applied

    // @ts-ignore
    const preset: any = TABLE_PRESETS[selectedStyle] || TABLE_PRESETS.THREE_LINE;
    const mark = htmlToMarkdown(table.current.outerHTML);
    //const style = wordStyleConfig || getStyleConfig(i18n.resolvedLanguage || 'es-US');
    await docApi.insertText(mark, {
      type: 'markdown',
      style: {
        table: {
          theme: selectedStyle,
          config: preset
        }
      }
    });
  };
  const onNewsheet = async () => {
    await sheetApi.initSheet('Sheet', [], { active: true });
    await sheetApi.insertTable(convertToArray(), getTableOption());
  };
  const onAppend = async () => {
    await sheetApi.appendRows(convertToArray(false));
  };
  const onSelectTheme = (key: string) => {
    setSelectedStyle(key);
    // Persist selection
    // localStorage.setItem('chat-list-table-style', key);
    const defaultConfig = getStyleConfig(i18n.resolvedLanguage || 'es-US');
    const newConfig = wordStyleConfig || defaultConfig;
    setWordStyleConfig({
      ...newConfig,
      table: {
        theme: key,
        // @ts-ignore
        config: TABLE_PRESETS[key]
      }
    });
    applyPresetStyle(key);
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
    // const savedStyle = localStorage.getItem('chat-list-table-style') || 'THREE_LINE';
    const defaultConfig = getStyleConfig(i18n.resolvedLanguage || 'es-US');
    const savedStyle = wordStyleConfig?.table?.theme || defaultConfig?.table?.theme || 'THREE_LINE';
    if (savedStyle != selectedStyle) {
      setSelectedStyle(savedStyle);
    }
    applyPresetStyle(savedStyle);
  }, [wordStyleConfig]);

  if (!showMenu) {
    return (
      <div className={cn("w-full dark:bg-slate-900", showScroll ? "overflow-auto" : "")}
      >
        <table ref={table} className={cn(className, 'dark:text-slate-300')} {...props}>
          {children}
        </table>
      </div>
    );
  }
  return (
    <>
      <div
        className={cn("w-full dark:bg-slate-900", showScroll ? "overflow-auto" : "")}
      >
        <table ref={table} className={cn(className, 'dark:text-slate-300')} {...props}>
          {children}
        </table>
      </div>
      <div className="flex flex-row mb-2 w-full text-sm justify-start">
        <IconButton
          title={t('common.table.set_style_tip')}
          className={cn([
            ` w-auto px-1 py-3 shrink-0`,
          ])}
          onClick={() => setOpen(true)}
          icon={<Palette size={14} />}
        >
          {t('common.table.set_style')}
        </IconButton>
        {
          (docType === 'doc' || docType === 'sheet' || docType === 'slide' || docType == 'email') && (
            <IconButton
              title={t('common.table.insert_tip')}
              className=' w-auto ml-1 px-1 py-3 shrink-0'
              onClick={onInsert}
              icon={Sheet}
            >
              {t('common.table.insert')}
            </IconButton>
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
        <IconButton
          className=' w-auto ml-1 px-1 py-3 shrink-0'
          onClick={copyTable}
          icon={copyOk ? Check : Copy}
        >
          {t('common.copy')}
        </IconButton>
      </div>
      <Modal
        open={open}
        title="Table Style"
        showClose={true}
        onClose={handleClose}
        showConfirm={false}
      >
        <div className='max-w-[80vw] overflow-auto' style={{ maxHeight: '80vh' }}>
          <TableStyleSelector
            value={selectedStyle}
            onChange={onSelectTheme}
            presets={TABLE_PRESETS}
          />
        </div>
      </Modal>
    </>
  );
});
