import React, { useEffect, useRef, useState } from 'react';
import colors from 'chat-list/data/templates/colors';
import useChatState from 'chat-list/hook/useChatState';
import { Grid3X3 } from 'lucide-react';
import IconButton from '../button';
import XLSX from 'xlsx';
import { ITableOption } from 'chat-list/types/api/sheet';

interface ITableProps {
  className?: string;
  children?: React.ReactNode;
  showMenu?: boolean;
}

export default React.memo(function Table({
  className,
  children,
  showMenu = true,
  ...props
}: ITableProps) {
  const [colorIndex, setColor] = useState(0);
  const [open, setOpen] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  const { docType } = useChatState();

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


  const downLoadExcel = async () => {
    const ws = XLSX.utils.table_to_sheet(table.current);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    XLSX.writeFile(wb, "SheetJS.xlsx");
  }

  useEffect(() => {
    setTableStyle(colors[0]);
  }, []);

  if (!showMenu) {
    return (
      <table ref={table} className={className} {...props}>
        {children}
      </table>
    )
  }
  return (
    <>
      <table style={{ borderSpacing: 0, borderCollapse: 'collapse', margin: '4px 0' }} ref={table} className={className} {...props}>
        {children}
      </table>
      <IconButton
        onClick={downLoadExcel}
        icon={Grid3X3}
      >
        Download
      </IconButton>
    </>
  );
});
