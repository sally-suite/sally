import { DataValidationColConfig, ITableOption } from "chat-list/types/api/sheet";
import { columnNum2letter, pixelsToPoints, transposeArray, convertRangeValues } from './utils'
import jwt_decode from "jwt-decode";
import { DOMAIN_NAME } from './constants'
import { runCode } from './code'
import { arrayToMarkdownTable } from 'chat-list/utils/common'
// import { ExcelScript } from '@microsoft/office-scripts-excel';

export const getEmail = async (): Promise<string> => {
    try {
        debugger;
        let userTokenEncoded = await OfficeRuntime.auth.getAccessToken();
        debugger;
        let userToken: any = jwt_decode(userTokenEncoded); // Using the https://www.npmjs.com/package/jwt-decode library.
        alert(userToken.name);
        // console.log(userToken.name); // user name
        // console.log(userToken.preferred_username); // email
        // console.log(userToken.oid); // user id
    } catch (exception) {
        console.error(exception)
        debugger;
        if (exception.code === 13003) {
            // SSO is not supported for domain user accounts, only
            // Microsoft 365 Education or work account, or a Microsoft account.
        } else {
            // Handle error
        }
    }
    return '';
}

export const getRange = (sheet: Excel.Worksheet, row: number, col: number, rowNum: number, colNum: number): Excel.Range => {
    const addr = columnNum2letter(col - 1) + row + ':' + columnNum2letter(col + colNum - 2) + (row + rowNum - 1);
    const range = sheet.getRange(addr);
    return range;
}

export const formatTable = async (options: ITableOption, sheetName?: string, address?: string) => {
    return await Excel.run(async (context) => {
        let sheets = context.workbook.worksheets;
        let tarSheet;
        if (sheetName) {
            tarSheet = sheets.getItemOrNullObject(sheetName)
        } else {
            tarSheet = sheets.getActiveWorksheet();
        }
        tarSheet.activate();
        // const sheet = context.workbook.worksheets.getActiveWorksheet();
        let addr = address;
        if (!addr) {
            addr = await getRangeA1Notation(sheetName);
        }

        const range = tarSheet.getRange(addr);
        range.load(['rowIndex', 'columnIndex', 'rowCount', 'columnCount'])
        await context.sync();

        const row = range.rowIndex + 1;
        const col = range.columnIndex + 1;
        const rowNum = range.rowCount
        const colNum = range.columnCount;
        // console.log(row, col, rowNum, colNum)
        await formatTableByRange(row, col, rowNum, colNum, options, sheetName)
    })
}

export const formatTableByRange = async (row: number, col: number, rowNum: number, colNum: number, options?: ITableOption, sheetName?: string) => {
    const {
        headerRowColor = '#80cf9c',
        headerFontColor = '#000000',
        firstRowColor = '#ffffff',
        secondRowColor = '#eaf8f0',
        footerRowColor = '#bbe7cc',
        borderColor = '#EDEDED',
        rowFontColor = '#000000',
        theme = 'LIGHT_GREY',
    } = (options || {});
    await Excel.run(async (context) => {
        let sheets = context.workbook.worksheets;
        let tarSheet;
        if (sheetName) {
            tarSheet = sheets.getItemOrNullObject(sheetName)
        } else {
            tarSheet = sheets.getActiveWorksheet();
        }
        tarSheet.activate();
        // 获取要格式化的数据范围
        var dataRange = getRange(tarSheet, row, col, rowNum, colNum); // 替换为你的数据范围
        tarSheet.tables.add(dataRange, true);

        if (Office.context.requirements.isSetSupported("ExcelApi", "1.2")) {
            tarSheet.getUsedRange().format.autofitColumns();
            tarSheet.getUsedRange().format.autofitRows();
        }

        // var headerRange = table.getHeaderRowRange();
        // headerRange.format.fill.color = headerRowColor;
        // headerRange.format.font.color = headerFontColor;
        // headerRange.format.font.bold = true;
        // headerRange.format.horizontalAlignment = 'Center';
        // var bodyRange = table.getDataBodyRange();
        // bodyRange.format.borders.load(['items'])
        // await context.sync();
        // bodyRange.format.borders.items.forEach((item) => {
        //     item.weight = 'Thin';
        //     item.color = borderColor;
        // })
        // for (let i = 0; i < rowNum; i++) {
        //     if (i % 2 == 0) {
        //         table.rows.getItemAt(i).getRange().format.fill.color = secondRowColor; // 偶数行背景色
        //     } else {
        //         table.rows.getItemAt(i).getRange().format.fill.color = firstRowColor; // 偶数行背景色
        //     }
        // }
    });
}

export const activeSheet = (sheetName: string, dataRange?: string) => {
    return Excel.run(async (context) => {
        let sheets = context.workbook.worksheets;
        sheets.load("items");
        await context.sync();
        const sheet = sheets.getItem(sheetName);
        sheet.activate();
        if (dataRange) {
            let addr = dataRange;
            if (dataRange.indexOf('!') > 0) {
                addr = dataRange.split('!')[1]
            }
            console.log('activeSheet', sheetName, addr)
            const range = sheet.getRange(addr);
            range.select();
        }
    });
}

export const initSheet = async (name: string, titles?: string[], options: ITableOption = {}): Promise<string> => {
    return await Excel.run(async (context) => {
        let sheets = context.workbook.worksheets;
        const { active } = options;
        if (!name) {
            const sheet = sheets.add();
            if (active) {
                sheet.activate();
            }
            await context.sync();
            return sheet.name;
        }
        // let tarSheet: Excel.Worksheet = worksheet.getActiveWorksheet();//worksheet.getItem(name);
        var tarSheet = sheets.getItemOrNullObject(name);

        // 加载Sheet对象以检查是否存在
        tarSheet.load("name");
        await context.sync();
        if (tarSheet.isNullObject) {
            // Sheet不存在，创建新的Sheet
            tarSheet = sheets.add(name);
            tarSheet.load("name");
            await context.sync();
        }
        if (active) {
            tarSheet.activate();
        }
        if (titles && titles.length > 0) {
            const col = columnNum2letter(titles.length - 1)
            const targetRange = tarSheet.getRange(`A1:${col}1`);
            targetRange.values = [titles]
            await context.sync();
            await formatTableByRange(1, 1, 5, titles.length, options as any, tarSheet.name);
        }
        return tarSheet.name;
    });
}

export async function copySheet(sourceSheet: string, targetSheet: string) {
    try {
        return await Excel.run(async (context) => {
            const tarSheet = context.workbook.worksheets.getItemOrNullObject(targetSheet)
            const sheetToCopy = context.workbook.worksheets.getItem(sourceSheet); // 要复制的工作表
            // let sampleSheet = myWorkbook.worksheets.getActiveWorksheet();
            let copiedSheet = sheetToCopy.copy(Excel.WorksheetPositionType.after, sheetToCopy);
            await context.sync();
            if (!tarSheet || tarSheet.isNullObject) {
                copiedSheet.name = targetSheet;
                await context.sync();
                return targetSheet;
            } else {
                copiedSheet.load(['name'])
                await context.sync();
                return copiedSheet.name;
            }

        });
    } catch (error) {
        console.error(error);
    }
}
export const setDataValidationAfterRow = async (rowIndex: number, colConfigs: DataValidationColConfig[], urls: string[], sheetName?: string, address?: string) => {
    await Excel.run(async (context) => {
        let sheet;
        if (sheetName) {
            sheet = context.workbook.worksheets.getItem(sheetName);
        } else {
            sheet = context.workbook.worksheets.getActiveWorksheet();
        }
        let range;
        if (address) {
            range = sheet.getRange(address);
        } else {
            range = sheet.getUsedRange();
        }
        range.load(['rowIndex', 'rowCount', 'columnIndex'])

        const lastRowRange = range.getLastRow();
        lastRowRange.load("rowIndex");
        // range.load("rowIndex");
        // range.load("rowCount");
        await context.sync();

        const lastRow = lastRowRange.rowIndex;
        console.log(lastRow)
        const rowNum = Math.max(lastRow - rowIndex, 5);

        // 创建一个数组来存储需要进行 context.trackedObjects.add() 的范围对象
        const trackedRanges: (Excel.Range | Excel.ConditionalFormat)[] = [];
        const colorMap = [
            '#C6E9FF', // 更浅蓝色
            '#FFE0B2', // 更浅橙色
            '#B3FFB3', // 更浅绿色
            '#FFB2B2', // 更浅红色
            '#D9CCE5', // 更浅紫色
            '#DAD3C3', // 更浅棕色
            '#FFD9EB', // 更浅粉红色
            '#DCDCDC', // 更浅灰色
            '#F5F7B2', // 更浅黄色
            '#B2EFFF', // 更浅青色
        ];
        for (const { col, type, options } of colConfigs) {
            let cellRange = getRange(sheet, rowIndex + 1, col + 1, rowNum, 1);
            if (address) {
                // if address is set, use address to get range
                const startRow = range.rowIndex + rowIndex;
                const startCol = range.columnIndex + col;
                const numRows = range.rowCount - rowIndex;
                cellRange = getRange(sheet, startRow + 1, startCol + 1, numRows, 1);
            }

            trackedRanges.push(cellRange);
            cellRange.load('address');

            if (type === 'string') {
                cellRange.numberFormat = [["@"]];
                if (options.length > 0) {
                    cellRange.dataValidation.rule = {
                        list: {
                            inCellDropDown: true,
                            source: options.join(',')
                        }
                    }
                }
            } else if (type === 'boolean') {
                cellRange.dataValidation.rule = {
                    list: {
                        inCellDropDown: true,
                        source: 'Yes,No'
                    }
                }
            }

            for (let i = 0; i < options.length; i++) {
                if (colorMap[i]) {
                    const conditionalFormat = cellRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
                    conditionalFormat.cellValue.format.fill.color = colorMap[i];
                    conditionalFormat.cellValue.rule = {
                        formula1: `="${options[i]}"`,
                        operator: "EqualTo"
                    };
                    // 添加到trackedRanges，以便在所有操作完成后移除
                    trackedRanges.push(conditionalFormat);
                }
            }
        }

        // 确保一次性加载和同步所有已跟踪的对象
        await context.sync();

        // 在所有操作完成之后，从上下文跟踪列表中移除对象
        trackedRanges.forEach(range => context.trackedObjects.remove(range));

        // 最后再次同步以确保所有更改生效
        await context.sync();
    });
}

export const getValues = async (
    limit?: number,
    sheetName = '',
    options: { range: 'default' | 'all'; includeFormulas?: boolean } = { range: 'default' }
): Promise<string> => {
    return await Excel.run(async (context) => {
        let sheet = context.workbook.worksheets.getActiveWorksheet();
        if (sheetName) {
            sheet = context.workbook.worksheets.getItem(sheetName);
        }

        let address = '';
        if (options.range === 'default') {
            let selectedRange = context.workbook.getSelectedRange();
            selectedRange.load(['rowCount', 'columnCount', 'address']);
            await context.sync();

            if (selectedRange.rowCount > 1 || selectedRange.columnCount > 1) {
                const [name, addr] = selectedRange.address.split('!');
                if (!sheetName || name === sheetName) {
                    address = addr;
                }
            }
            if (!address) {
                selectedRange = sheet.getUsedRange();
                selectedRange.load('address');
                await context.sync();
                address = selectedRange.address;
            }
        } else if (options.range === 'all') {
            const selectedRange = sheet.getUsedRange();
            selectedRange.load('address');
            await context.sync();
            address = selectedRange.address;
        }

        const range = sheet.getRange(address);
        const loadProps = ['values', 'numberFormat'];
        if (options.includeFormulas) {
            loadProps.push('formulas');
        }
        range.load(loadProps);
        await context.sync();

        if (!range.values) {
            return JSON.stringify([]);
        }

        const convertedValues = convertRangeValues(range.values, range.numberFormat);

        const result = convertedValues.map((row, rowIdx) =>
            row.map((value, colIdx) => {
                if (options.includeFormulas) {
                    const formula = range.formulas[rowIdx][colIdx];
                    // 有公式：返回 "eq:=SUM(A1:A3)"，还原时去掉 eq: 即可
                    if (typeof formula === 'string' && formula.startsWith('=')) {
                        return 'eq:' + formula;
                    }
                }
                // 无公式或不需要公式：返回原始值
                return value;
            })
        );

        if (!limit) {
            return JSON.stringify(result);
        }
        return JSON.stringify(result.slice(0, limit));
    });
};

export const setValues = async (values: string[][], sheetName?: string, address?: string) => {
    return await Excel.run(async (context) => {
        try {
            const sheets = context.workbook.worksheets
            let tarSheet;
            if (sheetName) {
                tarSheet = sheets.getItemOrNullObject(sheetName);
            } else {
                tarSheet = sheets.getActiveWorksheet();
            }

            let startRow = 1, startColumn = 1;
            if (address) {
                const range = tarSheet.getRange(address);
                range.load(['rowIndex', 'columnIndex']);
                await context.sync();
                startRow = range.rowIndex + 1;
                startColumn = range.columnIndex + 1;
            }

            if (!values || values.length == 0) {
                return;
            }

            const numRows = values.length;
            const numColumns = values[0].length;
            const dataRange = getRange(tarSheet,
                startRow,
                startColumn,
                numRows,
                numColumns
            );

            if (numRows > 0 && numColumns > 0) {
                const formulas = values.map(row => row.map(cell => {
                    if (typeof cell === 'string') {
                        if (cell.startsWith('eq:=')) {
                            return cell.substring(3);
                        }
                        if (cell.startsWith('=')) {
                            return cell;
                        }
                    }
                    return cell;
                }));
                dataRange.formulas = formulas;
                dataRange.select();
            }
            await context.sync();
        } catch (err) {
            console.log(err);
        }
    });

}

export const getRangeA1Notation = async (sheetName: string) => {
    return await Excel.run(async (context) => {
        // check if sheet Name is current sheet, if it is current sheet, check select range
        // if not current sheet, check used range
        let activeSheet = context.workbook.worksheets.getActiveWorksheet();
        activeSheet.load(['name']);
        await context.sync();
        if (sheetName && activeSheet.name != sheetName) {
            const tarSheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
            tarSheet.load(['isNullObject'])
            await context.sync();
            if (!tarSheet.isNullObject) {
                const usedRange = tarSheet.getUsedRange();
                usedRange.load('address')
                await context.sync();
                return usedRange.address.split('!')[1];
            } else {
                return '';
            }
        }
        const selectedRange = context.workbook.getSelectedRange();
        selectedRange.load(['rowCount', 'columnCount', 'address'])
        await context.sync();
        if (selectedRange.rowCount > 1 || selectedRange.columnCount > 1) {
            return selectedRange.address.split('!')[1];
        } else {
            const usedRange = activeSheet.getUsedRange();
            usedRange.load('address')
            await context.sync();
            return usedRange.address.split('!')[1];
        }


        // let sheet
        // if (sheetName) {
        //     sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
        //     sheet.load(['isNullObject'])
        //     await context.sync();
        // }

        // if (!sheet || sheet.isNullObject) {
        //     sheet = context.workbook.worksheets.getActiveWorksheet();
        // }
        // sheet.load(['name'])
        // await context.sync();
        // let range
        // if (sheetName) {
        //     if (sheet.name === sheetName) {
        //         range = context.workbook.getSelectedRange();
        //         range.load(['rowCount', 'columnCount', 'address'])
        //         await context.sync();
        //         if (range.rowCount > 1 || range.columnCount > 1) {
        //             return range.address.split('!')[1];
        //         }
        //     }
        //     range = sheet.getUsedRange();
        // } else {
        //     range = context.workbook.getSelectedRange();
        //     range.load(['rowCount', 'columnCount', 'address'])
        //     await context.sync();
        //     if (range.rowCount > 1 || range.columnCount > 1) {
        //         return range.address.split('!')[1];
        //     }
        //     range = sheet.getUsedRange();
        // }

        // range.load('address')
        // await context.sync();
        // return range.address.split('!')[1];
    });
}



export const setFormula = async (formula: string) => {
    return await Excel.run(async function (context) {
        var selectedRange = context.workbook.getSelectedRange();
        selectedRange.formulas = [[`=${formula}`]];
        await context.sync();
    })
}

export const getRowColNum = async (sheetName?: string, rangeAddress?: string): Promise<{ row: number, col: number, rowNum: number; colNum: number; }> => {
    return Excel.run(async function (context) {
        let sheet
        if (sheetName) {
            sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
            sheet.load(['isNullObject'])
            await context.sync();
        }
        if (!sheet || sheet.isNullObject) {
            sheet = context.workbook.worksheets.getActiveWorksheet();
        }
        let selectedRange;
        if (rangeAddress) {
            selectedRange = sheet.getRange(rangeAddress);
        } else {
            selectedRange = context.workbook.getSelectedRange();
        }
        // let selectedRange = context.workbook.getSelectedRange();
        selectedRange.load(['rowCount', 'columnCount', 'address'])
        await context.sync();
        let address;
        if (selectedRange.rowCount > 1 || selectedRange.columnCount > 1) {
            const [name, addr] = selectedRange.address.split('!');
            if (!sheetName || name == sheetName) {
                address = addr;
            }
        }
        if (!address) {
            selectedRange = sheet.getUsedRange();
            selectedRange.load('address')
            await context.sync();
            address = selectedRange.address
        }

        const range = sheet.getRange(address)
        range.load(['rowIndex', 'rowCount', 'columnIndex', 'columnCount', 'address'])
        await context.sync();
        if (range.rowCount > 1 || range.columnCount > 1) {
            // console.log('range.rowIndex', range.rowIndex)
            // console.log('range.columnIndex', range.columnIndex)
            return {
                row: range.rowIndex + 1,
                col: range.columnIndex + 1,
                rowNum: range.rowCount,
                colNum: range.columnCount
            }
        }
        return {
            col: 1,
            row: 1,
            rowNum: 1,
            colNum: 1
        }
    })
}


export const transposeTable = () => {
    return Excel.run(async function (context) {
        const sheet = context.workbook.worksheets.getActiveWorksheet();
        const range = sheet.getUsedRange(true);
        range.load(['values']);
        await context.sync();
        const data = range.values;
        const transposedData = transposeArray(data);
        range.clear();
        const newRange = getRange(sheet, 1, 1, transposedData.length, transposedData[0].length);
        newRange.values = transposedData;
        await context.sync();
    });

}

export const insertImage = (dataUrl: string, width?: number, height?: number) => {
    return Excel.run(async function (context) {
        // const sheet = context.workbook.worksheets.getActiveWorksheet();
        const startIndex = dataUrl.indexOf("base64,");
        const myBase64 = dataUrl.substr(startIndex + 7);
        const range = context.workbook.getSelectedRange();
        range.load(['top', 'left'])
        await context.sync();
        var image = range.worksheet.shapes.addImage(myBase64);
        image.left = range.left;
        image.top = range.top;
        image.width = pixelsToPoints(width || 600);
        image.height = pixelsToPoints(height || 400);
        await context.sync();
    });
}

export const showModalDialog = async (file: string, title: string, width?: number, height?: number, callback?: (arg: any) => void): Promise<void> => {
    let dialog: Office.Dialog = null;
    async function processMessage(arg: any) {
        // console.log(arg.message)
        // console.log(callback);
        // console.log(arg.message)
        const event = JSON.parse(arg.message);
        await callback?.(event);
        if (event.type == 'close') {
            dialog.close();
        }
    }
    Office.context.ui.displayDialogAsync(
        `${DOMAIN_NAME}/${file}.html`,
        { height: 70, width: 80, displayInIframe: true },
        function (result) {
            dialog = result.value;
            dialog.addEventHandler(Office.EventType.DialogMessageReceived, processMessage);
        }
    );
}

interface AddChartOption {
    address: string,
    type: string,
    title: string,
    xAxisTitle: number,
    yAxisTitle: string,
    yAxisTitles: number[],
    isStack: boolean,
    position?: number[]
}

export const AddChart = async (option: AddChartOption) => {
    const {
        address = '',
        type = 'Line',
        title = '',
        xAxisTitle = 1,
        yAxisTitle = '',
        yAxisTitles = [],
        isStack = false,
        position = []
    } = option;

    const chartMap: { [x: string]: Excel.ChartType } = {
        // Timeline: Excel.ChartType.,
        Area: Excel.ChartType.area,
        Bar: Excel.ChartType.barClustered,
        Bubble: Excel.ChartType.bubble,
        // Candlestick: Excel.ChartType.can,
        Column: Excel.ChartType.columnClustered,
        // Combo: Excel.ChartType.combo,
        // Gauge: Excel.ChartType.gauge,
        Geo: Excel.ChartType.regionMap,
        Histogram: Excel.ChartType.histogram,
        Radar: Excel.ChartType.radar,
        Line: Excel.ChartType.line,
        // Org: Excel.ChartType.org,
        Pie: Excel.ChartType.pie,
        Scatter: Excel.ChartType.xyscatter,
        // Sparkline: Excel.ChartType.sparkline,
        // SteppedArea: Excel.ChartType.st,
        // Table: Excel.ChartType.table,
        Treemap: Excel.ChartType.treemap,
        Waterfall: Excel.ChartType.waterfall,
    };
    return await Excel.run(async (context) => {
        try {
            let sheet, activeRange;
            // 从address分析出sheet name和address,可能没有sheet name
            if (address.indexOf('!') > -1) {
                const [sheetName, addr] = address.split('!');
                sheet = context.workbook.worksheets.getItem(sheetName);
                activeRange = sheet.getRange(addr);

            } else {
                sheet = context.workbook.worksheets.getActiveWorksheet()
                activeRange = sheet.getRange(address);
            }
            // if (address) {
            //     activeRange = sheet.getRange(address);
            // } else {
            try {
                activeRange.load(['rowCount', 'columnCount'])
                await context.sync();
                if (activeRange.rowCount <= 1 && activeRange.columnCount <= 1) {
                    if (address) {
                        activeRange = sheet.getRange(address);
                    } else {
                        activeRange = sheet.getUsedRange();
                    }

                }
            } catch (e) {
                activeRange = sheet.getUsedRange();
            }
            // }
            activeRange.load(['rowCount', 'rowIndex', 'columnIndex', 'columnCount', 'address', 'values', 'left', 'width'])
            await context.sync();

            let headers = activeRange.values[0];
            const row = activeRange.rowIndex + 1;
            const col = activeRange.columnIndex + 1;
            const numRows = activeRange.rowCount;
            const numCols = activeRange.columnCount;
            const titles: any = [xAxisTitle];
            const columns: number[] = titles.concat(yAxisTitles);
            const titleCols: { col: number, title: string }[] = columns.map((col: number) => {
                const title = headers[col - 1];
                return {
                    title: title,
                    col: col
                }
            }).filter(p => !!p);
            if (titleCols.length <= 0) {
                throw new Error("No title column,please check the title you input.");
            }
            if (titleCols.length <= 1) {
                throw new Error("Plese input right title.");
            }
            const ranges = titleCols.map(({ col, title }) => {
                const addr = columnNum2letter(col - 1) + (row + 1) + ':' + columnNum2letter(col - 1) + (row + numRows - 1);
                const range = sheet.getRange(addr);
                return {
                    title,
                    addr,
                    range
                }
            });

            const dataRangeLeft = activeRange.left + activeRange.width;

            let chart;
            if (type == 'Waterfall' || type == 'Waterfall') {
                chart = sheet.charts.add(
                    chartMap[type] || 'Line',
                    activeRange,
                    Excel.ChartSeriesBy.auto);
            } else if (type == 'Bubble') {
                chart = sheet.charts.add(
                    chartMap[type] || 'Line',
                    activeRange,
                    Excel.ChartSeriesBy.auto);
                chart.series.load(['count', 'items', 'name']);
                await context.sync();
                if (chart.series.count > 0) {
                    for (let i = 0; i < chart.series.count; i++) {
                        const serie = chart.series.items[i];
                        serie.setXAxisValues(ranges[0].range);
                        serie.setBubbleSizes(ranges[i + 1].range);
                    }
                }
            } else {
                for (let i = 1; i < ranges.length; i++) {
                    let serie
                    if (i == 1) {
                        chart = sheet.charts.add(
                            chartMap[type] || 'Line',
                            ranges[0].range,
                            Excel.ChartSeriesBy.auto);
                        chart.series.load(['count', 'items', 'name']);
                        await context.sync();
                        serie = chart.series.items[0];
                    } else {
                        serie = chart.series.add(ranges[i].title);
                    }
                    // 修改图例
                    serie.name = ranges[i].title;
                    serie.setXAxisValues(ranges[0].range);
                    serie.chartType = chartMap[type] || 'Line';
                    serie.setValues(ranges[i].range)
                }
            }

            // const addrs = ranges.map(p => p.addr).join(',')
            // console.log(addrs)
            // const allrange = sheet.getRanges(addrs);
            // let chart = sheet.charts.add(
            //     chartMap[type] || 'Line',
            //     allrange,
            //     Excel.ChartSeriesBy.auto);
            // chart.series.load(['count', 'items', 'name']);
            // await context.sync();

            chart.title.text = title;
            chart.legend.format.fill.setSolidColor("white");
            chart.left = dataRangeLeft + pixelsToPoints(position?.[0] || 50)
            chart.top = pixelsToPoints(position?.[1] || 50)
            chart.width = pixelsToPoints(360)
            chart.height = pixelsToPoints(240)

            await context.sync();
            const base64 = await chart.getImage(600, 400, 'FitAndCenter')
            await context.sync();
            activeRange.select();

            return `data:image/jpeg;base64,${base64.value}`;
        } catch (error) {
            console.error(error);
            throw new Error("Error in create chart:" + error.message + '\n\n' + error.stack);
            // console.log(err);
        }
    });
}

export const insertText = async (text: string) => {
    return await Excel.run(async (context) => {
        try {
            const values = [[text]]
            const sheets = context.workbook.worksheets
            const tarSheet = sheets.getActiveWorksheet();

            const range = context.workbook.getSelectedRange();
            range.load(['rowCount', 'rowIndex', 'columnCount', 'columnIndex'])
            await context.sync();
            let startRow = 1, startColumn = 1;
            startRow = range.rowIndex + 1;
            startColumn = range.columnIndex + 1;

            const numRows = values.length;
            const numColumns = values[0].length;
            const dataRange = getRange(tarSheet,
                startRow,
                startColumn,
                numRows,
                numColumns
            );

            if (numRows > 0 && numColumns > 0) {
                dataRange.values = values;
            }
            await context.sync();
        } catch (err) {
            console.log(err);
        }
    });

}


export const insertTable = async (values: string[][], options: ITableOption) => {
    await setValues(values);
    await formatTable(options);
}


export const insertRows = async (row: number, col: number, dataArray: string[][]) => {
    const newRowNum = dataArray.length;
    if (!newRowNum) {
        return;
    }
    const context = await Excel.run(async (context) => context);
    const sheet = context.workbook.worksheets.getActiveWorksheet();
    // const range = sheet.getUsedRange(true);
    // range.load(['rowIndex', 'rowCount', 'columnIndex', 'columnCount', 'address'])
    // await context.sync();
    const startRow = row;
    const startColumn = col;
    const numRows = dataArray.length;
    const numColumns = dataArray[0].length;
    const dataRange = getRange(sheet,
        startRow,
        startColumn,
        numRows,
        numColumns
    );
    dataRange.values = dataArray;
    await context.sync();
}

/**
 * Append rows to sheet
 * @param {Array} dataArray data[][]
 * @returns
 */
export const appendRows = async (dataArray: string[][] = []) => {
    const newRowNum = dataArray.length;
    if (!newRowNum) {
        return;
    }
    const context = await Excel.run(async (context) => context);
    const sheet = context.workbook.worksheets.getActiveWorksheet();
    const range = sheet.getUsedRange(true);
    range.load(['rowIndex', 'rowCount', 'columnIndex', 'columnCount', 'address'])
    await context.sync();
    const lastRow = range.rowCount + 1;
    const startCol = range.columnIndex + 1;
    await insertRows(lastRow, startCol, dataArray);
}

export async function highlightRowsWithColor(rowsToHighlight: number[] = [], highlightColor = '#f6b26b') {
    try {
        await Excel.run(async (context) => {
            const sheet = context.workbook.worksheets.getActiveWorksheet();

            // 清除之前的高亮
            // sheet.getRange().format.fill.clear();
            const usedRange = sheet.getUsedRange(true);
            // usedRange.format.fill.clear();
            usedRange.load(['columnCount'])
            await context.sync();
            // 遍历每一行，如果行号在 rowsToHighlight 中，则高亮该行
            rowsToHighlight.forEach(async (row) => {
                debugger;
                const range = sheet.getRangeByIndexes(row - 1, 0, 1, usedRange.columnCount);
                range.format.fill.color = highlightColor;
            });
            await context.sync();
        });
    } catch (error) {
        console.error(error);
    }
}

export async function clearHighlightRows() {
    try {
        await Excel.run(async (context) => {
            const sheet = context.workbook.worksheets.getActiveWorksheet();
            // 清除之前的高亮
            sheet.getRange().format.fill.clear();
            await context.sync();
        });
    } catch (error) {
        console.error(error);
    }
}


// 处理选择更改事件
async function handleSelectionChanged(): Promise<{ address: string, values: string[][] }> {
    const context = await Excel.run(async (context) => context);

    // 获取选择范围
    var selectedRange = context.workbook.getSelectedRange();

    // 加载范围中的值
    selectedRange.load(["address", "values"]);

    // 执行操作
    await context.sync();
    // 获取选择的文本
    // var selectedText = selectedRange.values;

    // 处理选择事件，可以输出到控制台或执行其他操作
    // console.log("Selected text: " + selectedText);
    return {
        address: selectedRange.address,
        values: selectedRange.values
    };
}

export const registSelectEvent = async (callback: (agrs: { address: string, values: string[][] }) => void): Promise<() => void> => {
    const context = await Excel.run(async (context) => context);

    const registedCallbck = async (args: any) => {

        let currentWorkbook: Excel.Workbook;
        let currentSheet: Excel.Worksheet;

        currentWorkbook = args.workbook;

        currentSheet = currentWorkbook.worksheets.getActiveWorksheet();
        currentSheet.load(['name', 'address'])
        await context.sync();
        const { values, address } = await handleSelectionChanged()
        callback({ address: address, values })
    };
    context.workbook.onSelectionChanged.add(registedCallbck);
    // context.workbook.onActivated.add(async (args) => {
    //     console.log('onActivated')
    //     console.log(args)
    //     if (currentSheet) {
    //         currentSheet.onSelectionChanged.remove(onSelectionRange)
    //     }
    //     currentSheet = context.workbook.worksheets.getActiveWorksheet();
    //     currentSheet.onSelectionChanged.add(onSelectionRange);
    // });
    // 注册选择更改事件
    // currentSheet.onSelectionChanged.add(onSelectionRange);
    // currentSheet.onSelectionChanged.remove(onSelectionRange)
    // 执行操作
    context.sync();
    return () => {
        context.workbook.onSelectionChanged.remove(registedCallbck);
    }
}


export const runScript = runCode;

function getFileName() {
    const url = Office.context.document.url;
    if (url) {
        const fileName = url.split('/').pop().split('\\').pop();
        // const extension = fileName.split('.').pop();
        // console.log('文件名:', fileName);
        // console.log('扩展名:', extension); // 例如 "xlsx", "docx", "pptx"
        return fileName;
    } else {
        console.log('文件尚未保存，无法获取扩展名');
        return 'Untitled.xlsx';
    }
}

export async function getSheetInfo() {
    return await Excel.run(async (context) => {
        const workbook = context.workbook;
        const sheets = workbook.worksheets;
        sheets.load('items/name');
        const activeSheet = sheets.getActiveWorksheet();
        activeSheet.load('name')
        await context.sync();

        const current = activeSheet.name;
        const names = sheets.items.map((sheet) => sheet.name);
        const sheetInfo: any = [];

        let activeRange = workbook.getSelectedRange();
        activeRange.load(["address", "worksheet", 'rowCount', 'columnCount']);
        await context.sync();

        // If selection is single cell, check used range
        if (activeRange.rowCount <= 1 && activeRange.columnCount <= 1) {
            // But we want to get info for ALL sheets, so we iterate
        }
        console.log(activeRange.address)
        const activeRangeAddress = activeRange.address;//.split('!')[1] || activeRange.address;

        for (let i = 0; i < sheets.items.length; i++) {
            const sheet = sheets.items[i];
            let range;

            if (sheet.name === activeSheet.name && (activeRange.rowCount > 1 || activeRange.columnCount > 1)) {
                range = activeRange;
            } else {
                range = sheet.getUsedRange();
            }

            try {
                // Load range properties to check if it's valid/non-empty
                range.load(["rowIndex", "columnIndex", "rowCount", "columnCount", "address"]);
                await context.sync();
            } catch (e) {
                // Likely empty sheet
                continue;
            }

            if (range.rowCount === 0 || range.columnCount === 0) {
                continue;
            }

            // Limit to top 10 rows to avoid context limits
            const limitRows = 10;
            const numRows = Math.min(range.rowCount, limitRows);
            const numCols = range.columnCount;
            // Excel.Range.getRangeByIndexes is 0-indexed
            const subRange = sheet.getRangeByIndexes(range.rowIndex, range.columnIndex, numRows, numCols);

            subRange.load(["values", "numberFormat", "address"]);
            await context.sync();

            const values = subRange.values;
            if (!values || values.length === 0) continue;

            // 转换日期格式
            const convertedValues = convertRangeValues(values, subRange.numberFormat);

            const rowStart = range.rowIndex + 1; // 1-based for display
            const colStart = range.columnIndex; // 0-based for columnNum2letter

            const rowCoords = Array.from({ length: values.length }, (_, k) => rowStart + k);
            const colCoords = Array.from({ length: values[0].length }, (_, k) => columnNum2letter(colStart + k));

            const valuesWithCoords = [
                ['#', ...colCoords],
                ...convertedValues.map((row, i) => [`${rowCoords[i]}`, ...row])
            ];

            const markdown = arrayToMarkdownTable(valuesWithCoords);

            sheetInfo.push({
                sheetName: sheet.name,
                first10Rows: markdown,
                address: range.address,
                rowCount: range.rowCount,
                columnCount: range.columnCount,
                description: `Data range is ${range.address}, first10Rows is the first 10 rows of data in the data range. The first row of values is column letters, the first item of each row is row number`
            });
        }
        // const fileName = getFileName();
        return {
            fileName:'data.xlsx',
            filePath:`curren opened file, no real path, just use path:/input/data.xlsx in python.`,
            current,
            sheets: names,
            sheetInfo,
            activeRange: activeRangeAddress
        };
    });
}

/**
 *  获取指定范围的值
 * @param rowOrA1Notation 行号或A1表示法
 * @param column        列号
 * @param numRows       行数
 * @param numColumns    列数
 * @returns 
 */
export const getValuesByRange = async (rowOrA1Notation: number | string, column?: number, numRows?: number, numColumns?: number, sheetName?: string, includeFormulas?: boolean): Promise<string> => {
    return Excel.run(async (context) => {
        let sheet
        if (sheetName) {
            sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
            sheet.load(['isNullObject'])
            await context.sync();
        }
        if (!sheet || sheet.isNullObject) {
            sheet = context.workbook.worksheets.getActiveWorksheet();
        }
        if (typeof rowOrA1Notation == 'string') {
            const range = sheet.getRange(rowOrA1Notation);
            const loadProps = ['values', 'numberFormat', 'formulas'];

            range.load(loadProps);
            await context.sync();
            const convertedValues = convertRangeValues(range.values, range.numberFormat);

            if (includeFormulas) {
                for (let rowIdx = 0; rowIdx < convertedValues.length; rowIdx++) {
                    for (let colIdx = 0; colIdx < convertedValues[rowIdx].length; colIdx++) {
                        const formula = range.formulas[rowIdx][colIdx];
                        // 有公式：返回 "eq:=SUM(A1:A3)"，还原时去掉 eq: 即可
                        if (typeof formula === 'string' && formula.startsWith('=')) {
                            convertedValues[rowIdx][colIdx] = 'eq:' + formula;
                        }
                    }
                }
            }
            return JSON.stringify(convertedValues);
        } else if (typeof rowOrA1Notation == 'number') {
            const range = sheet.getRangeByIndexes(rowOrA1Notation - 1, column - 1, numRows, numColumns);
            const loadProps = ['values', 'numberFormat', 'formulas'];

            range.load(loadProps);
            await context.sync();
            const convertedValues = convertRangeValues(range.values, range.numberFormat);
            if (includeFormulas) {
                for (let rowIdx = 0; rowIdx < convertedValues.length; rowIdx++) {
                    for (let colIdx = 0; colIdx < convertedValues[rowIdx].length; colIdx++) {
                        const formula = range.formulas[rowIdx][colIdx];
                        // 有公式：返回 "eq:=SUM(A1:A3)"，还原时去掉 eq: 即可
                        if (typeof formula === 'string' && formula.startsWith('=')) {
                            convertedValues[rowIdx][colIdx] = 'eq:' + formula;
                        }
                    }
                }
            }
            return JSON.stringify(convertedValues);
        }
        return '';
    });
}
/**
 *  设置指定范围的值
 * @param values          值
 * @param rowOrA1Notation   行号或A1表示法 
 * @param column            列号   
 * @param numRows           行数  
 * @param numColumns        列数
 * @returns 
 */
export const setValuesByRange = (values: string[][], rowOrA1Notation: number | string, column?: number, numRows?: number, numColumns?: number, sheetName?: string): Promise<void> => {
    return Excel.run(async (context) => {
        let sheet
        if (sheetName) {
            sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
            sheet.load(['isNullObject'])
            await context.sync();
        }
        if (!sheet || sheet.isNullObject) {
            sheet = context.workbook.worksheets.getActiveWorksheet();
        }

        if (!values || values.length === 0 || !values[0] || values[0].length === 0) return;

        const formulas = values.map(row => row.map(cell => {
            if (typeof cell === 'string') {
                if (cell.startsWith('eq:=')) {
                    return cell.substring(3);
                }
                if (cell.startsWith('=')) {
                    return cell;
                }
            }
            return cell;
        }));

        const dataRows = formulas.length;
        const dataCols = formulas[0].length;

        if (typeof rowOrA1Notation == 'string') {
            const range = sheet.getRange(rowOrA1Notation);
            range.load(['rowIndex', 'columnIndex']);
            await context.sync();

            const targetRange = sheet.getRangeByIndexes(range.rowIndex, range.columnIndex, dataRows, dataCols);
            targetRange.formulas = formulas;
            return context.sync();
        } else if (typeof rowOrA1Notation == 'number') {
            const startRow = rowOrA1Notation;
            const startCol = column || 1;
            const rowsToSet = (numRows && numRows > 0) ? Math.min(numRows, dataRows) : dataRows;
            const colsToSet = (numColumns && numColumns > 0) ? Math.min(numColumns, dataCols) : dataCols;

            const range = sheet.getRangeByIndexes(startRow - 1, startCol - 1, rowsToSet, colsToSet);

            let finalFormulas = formulas;
            if (rowsToSet < dataRows || colsToSet < dataCols) {
                finalFormulas = formulas.slice(0, rowsToSet).map(r => r.slice(0, colsToSet));
            }
            range.formulas = finalFormulas;
            return context.sync();
        }
    });
};

export const getActiveRange = async () => {
    return Excel.run(async (context) => {
        const sheet = context.workbook.worksheets.getActiveWorksheet();
        let range = context.workbook.getSelectedRange();
        range.load(['rowIndex', 'columnIndex', 'rowCount', 'columnCount', 'address', 'values', 'numberFormat'])
        await context.sync();
        // 转换日期格式
        const convertedValues = convertRangeValues(range.values, range.numberFormat);
        return {
            address: range.address,
            values: convertedValues,
            row: range.rowIndex + 1,
            col: range.columnIndex + 1,
            rowNum: range.rowCount,
            colNum: range.columnCount,
        }
    });
}

interface IValuesParams {
    column: number;
    title: string;
    summarize_by: "Unknown" | "Automatic" | "Sum" | "Count" | "Average" | "Max" | "Min" | "Product" | "CountNumbers" | "StandardDeviation" | "StandardDeviationP" | "Variance" | "VarianceP";
    show_as: string;
    chatType: string;
}

const ShowAsMap: any = {
    'DEFAULT': 'None',
    'PERCENT_OF_ROW_TOTAL': 'PercentOfRowTotal',
    'PERCENT_OF_COLUMN_TOTAL': 'PercentOfColumnTotal',
    'PERCENT_OF_GRAND_TOTAL': 'PercentOfGrandTotal',
}

export async function isSelectedRangePivotTable(context: any, dataRange: any) {
    try {
        const range = dataRange || context.workbook.getSelectedRange();
        range.load("isPartOfPivotTable");
        await context.sync();
        return range.isPartOfPivotTable;
    } catch (error) {
        console.error("Error checking if range is pivot table:", error);
        throw error;
    }
}

// 获取包含选中区域的透视表（如果存在的话）
export async function getPivotTableFromSelection(context: any, dataRange: any) {
    try {
        const sheet = context.workbook.worksheets.getActiveWorksheet();
        const range = dataRange || context.workbook.getSelectedRange();

        // 加载必要的属性
        range.load("isPartOfPivotTable");
        sheet.pivotTables.load("items");
        await context.sync();

        if (!range.isPartOfPivotTable) {
            return null;
        }

        // 遍历工作表中的所有透视表
        const pivotTables = sheet.pivotTables.items;
        for (let pivotTable of pivotTables) {
            // 加载透视表范围
            pivotTable.layout.load("layoutRange");
            await context.sync();

            // 检查选中区域是否在此透视表范围内
            if (this.isRangeOverlapping(range, pivotTable.layout.layoutRange)) {
                // 加载更多透视表属性以供使用
                pivotTable.load([
                    "name",
                    "rowHierarchies",
                    "columnHierarchies",
                    "dataHierarchies",
                    "filterHierarchies"
                ]);
                await context.sync();
                return pivotTable;
            }
        }
        return null;
    } catch (error) {
        console.error("Error getting pivot table from selection:", error);
        throw error;
    }
}


// const chartMap: { [x: string]: Excel.ChartType } = {
//     // Timeline: Excel.ChartType.,
//     Area: Excel.ChartType.area,
//     Bar: Excel.ChartType.barClustered,
//     Bubble: Excel.ChartType.bubble,
//     // Candlestick: Excel.ChartType.can,
//     Column: Excel.ChartType.columnClustered,
//     // Combo: Excel.ChartType.combo,
//     // Gauge: Excel.ChartType.gauge,
//     Geo: Excel.ChartType.regionMap,
//     Histogram: Excel.ChartType.histogram,
//     Radar: Excel.ChartType.radar,
//     Line: Excel.ChartType.line,
//     // Org: Excel.ChartType.org,
//     Pie: Excel.ChartType.pie,
//     Scatter: Excel.ChartType.xyscatter,
//     // Sparkline: Excel.ChartType.sparkline,
//     // SteppedArea: Excel.ChartType.st,
//     // Table: Excel.ChartType.table,
//     Treemap: Excel.ChartType.treemap,
//     Waterfall: Excel.ChartType.waterfall,
// };

const chartMap: { [x: string]: any } = {
    // Timeline: "",
    Area: "Area",
    Bar: "BarClustered",
    Bubble: "Bubble",
    // Candlestick: "",
    Column: "ColumnClustered",
    // Combo: "",
    // Gauge: "",
    Geo: "RegionMap",
    Histogram: "Histogram",
    Radar: "Radar",
    Line: "Line",
    // Org: "",
    Pie: "Pie",
    Scatter: "XYScatter",
    // Sparkline: "",
    // SteppedArea: "",
    // Table: "",
    Treemap: "Treemap",
    Waterfall: "Waterfall",
};


export async function createPivotSheet({
    pivot_table_name = '',
    source_range = '',
    rows = [],
    columns = [],
    values = [],
    filters = [],
    target_sheet = '',  // 新增：目标工作表名称
    target_address = 'A1',  // 新增：目标位置地址
}: {
    pivot_table_name?: string,
    source_range?: string,
    rows?: number[],  // 1-based column index
    columns?: number[],  // 1-based column index
    values?: IValuesParams[],  // column property is 1-based index
    filters?: number[],  // 1-based column index
    target_sheet?: string,  // 目标工作表名称（可选）
    target_address?: string,  // 目标位置（默认A1）
}): Promise<{
    pivotSheetName: string,
    pivotTableName: string
    values?: string[][],
    address?: string
} | null> {
    console.log('createPivotSheet', pivot_table_name, source_range, rows, columns, values, filters, target_sheet, target_address);
    return await Excel.run(async (context) => {
        try {
            if (!source_range) {
                throw new Error("Source range is required");
            }

            // 1. 初始化工作表和数据范围
            let sheet = context.workbook.worksheets.getActiveWorksheet();
            if (source_range.indexOf('!') > 0) {
                const sheetName = source_range.split('!')[0];
                sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
            }

            let address = source_range.indexOf('!') > 0 ? source_range.split('!')[1] : source_range;
            const dataRange = sheet.getRange(address);
            dataRange.load("values");

            // 第一次同步：获取基础数据
            await context.sync();

            if (sheet.isNullObject) {
                throw new Error(`Sheet ${source_range.split('!')[0]} not found`);
            }

            if (!dataRange || dataRange.values.length === 0) {
                throw new Error("Invalid data range - empty or undefined");
            }

            // 验证列索引
            const columnCount = dataRange.values[0].length;
            const validateColumnIndex = (index: number, name: string) => {
                if (index < 1 || index > columnCount) {
                    throw new Error(`Invalid ${name} index: ${index}. Column index should be between 1 and ${columnCount}`);
                }
            };

            rows.forEach(index => validateColumnIndex(index, 'row'));
            columns.forEach(index => validateColumnIndex(index, 'column'));
            values.forEach(({ column }) => validateColumnIndex(column, 'value'));
            filters.forEach(index => validateColumnIndex(index, 'filter'));

            // 2. 处理目标工作表
            let pivotSheet: Excel.Worksheet;
            let pivotTable: Excel.PivotTable;
            const isPivotTable = await isSelectedRangePivotTable(context, dataRange);
            let pivotTableName = pivot_table_name;

            if (isPivotTable) {
                // 如果选中的是透视表，直接使用
                pivotSheet = sheet;
                pivotTable = await getPivotTableFromSelection(context, dataRange);
            } else {
                // 确定目标工作表
                let targetSheetName = target_sheet;
                console.log('targetSheetName', targetSheetName);
                pivotSheet = context.workbook.worksheets.getItemOrNullObject(targetSheetName);

                await context.sync();

                // 如果目标工作表不存在，则创建
                console.log('pivotSheet.isNullObject', pivotSheet.isNullObject);
                if (pivotSheet.isNullObject) {
                    console.log('targetSheetName', targetSheetName);
                    pivotSheet = context.workbook.worksheets.add(targetSheetName);
                    await context.sync();
                }

                // 检查目标位置是否被占用
                const targetRange = pivotSheet.getRange(target_address);
                targetRange.load("values");
                await context.sync();

                // 检查目标区域是否为空或可以安全覆盖
                const isTargetEmpty = targetRange.values.every(row =>
                    row.every(cell => cell === "" || cell === null || cell === undefined)
                );
                console.log('isTargetEmpty', isTargetEmpty);
                if (!isTargetEmpty) {
                    // 如果目标位置已被占用，尝试查找可用位置
                    console.warn(`Target address ${target_address} is occupied. Checking for conflicts...`);

                    // 可选：自动寻找空白区域
                    // 这里可以实现更复杂的逻辑，比如向右或向下偏移
                    const usedRange = pivotSheet.getUsedRange(true);
                    usedRange.load(["rowIndex", "rowCount", "columnIndex", "columnCount", "address"]);
                    await context.sync();

                    // 记录警告但继续执行（透视表会覆盖该区域）
                    console.warn(`Warning: Pivot table will be created at ${target_address}, potentially overwriting existing data.`);
                    // 确定目标位置在usedRange的右侧
                    target_address = columnNum2letter(usedRange.columnIndex + usedRange.columnCount + 1) + (usedRange.rowIndex + 1);
                }
                console.log('target_address', target_address);

                // 获取放置透视表的目标单元格
                const rangeToPlacePivot = pivotSheet.getRange(target_address);
                console.log('rangeToPlacePivot', rangeToPlacePivot);
                // 生成唯一的透视表名称

                let i = 0;
                let nameExists = true;

                while (nameExists) {
                    try {
                        // 等待透视表数据完全加载
                        const pivotTables = pivotSheet.pivotTables;
                        pivotTables.load(['items']);
                        await context.sync();
                        const testPivot = pivotTables.getItemOrNullObject(pivotTableName);
                        await context.sync();
                        if (testPivot.isNullObject) {
                            nameExists = false;
                        } else {
                            pivotTableName = `${pivot_table_name}_${++i}`;
                        }
                    } catch (e) {
                        console.error(e);
                        nameExists = false;
                    }
                }
                // 创建透视表
                pivotTable = pivotSheet.pivotTables.add(pivotTableName, dataRange, rangeToPlacePivot);
                // 设置为表格布局
                pivotTable.layout.layoutType = Excel.PivotLayoutType.tabular;

                // 或者设置为大纲布局
                // pivotTable.layout.layoutType = Excel.PivotLayoutType.outline;

                // 可选：显示所有项目的标签
                pivotTable.layout.showColumnGrandTotals = true;
                pivotTable.layout.showRowGrandTotals = true;
            }

            // 3. 批量添加层次结构
            const hierarchies = {
                rows: rows.map(index => ({
                    type: 'row',
                    name: dataRange.values[0][index - 1],
                    hierarchy: pivotTable.hierarchies.getItem(dataRange.values[0][index - 1])
                })),
                columns: columns.map(index => ({
                    type: 'column',
                    name: dataRange.values[0][index - 1],
                    hierarchy: pivotTable.hierarchies.getItem(dataRange.values[0][index - 1])
                })),
                values: values.map(({ title, column, summarize_by }) => ({
                    type: 'value',
                    name: dataRange.values[0][column - 1],
                    title,
                    hierarchy: pivotTable.hierarchies.getItem(dataRange.values[0][column - 1]),
                    summarize_by: ((Excel.AggregationFunction as any)[summarize_by.toLowerCase()]) || Excel.AggregationFunction.sum
                })),
                filters: filters.map(index => ({
                    type: 'filter',
                    name: dataRange.values[0][index - 1],
                    hierarchy: pivotTable.hierarchies.getItem(dataRange.values[0][index - 1])
                }))
            };

            // 批量添加行
            for (const item of hierarchies.rows) {
                pivotTable.rowHierarchies.add(item.hierarchy);
                // row.name = item.name;
            }

            // 批量添加列
            for (const item of hierarchies.columns) {
                pivotTable.columnHierarchies.add(item.hierarchy);
            }

            // 批量添加值
            for (const item of hierarchies.values) {
                const dataHierarchy = pivotTable.dataHierarchies.add(item.hierarchy);
                dataHierarchy.summarizeBy = item.summarize_by;

                // 设置自定义显示名称
                if (item.title) {
                    dataHierarchy.name = item.title;
                }
            }

            // 批量添加过滤器
            for (const item of hierarchies.filters) {
                pivotTable.filterHierarchies.add(item.hierarchy);
            }
            // 加载透视表数据
            pivotTable.dataHierarchies.load("items");
            await context.sync();

            pivotSheet.activate();


            pivotSheet.load("name");
            await context.sync();
            return {
                pivotSheetName: pivotSheet.name,
                pivotTableName: pivotTableName,
            };

        } catch (error) {
            console.error("Error in createPivotSheet:", error);
            console.log(error.stack);
            throw new Error("Error in create pivot table:" + error.message + '\n\n' + error.stack);
        }
    });
}

// 辅助函数：检查区域是否重叠
export function checkRangeOverlap(
    range1: { startRow: number, startCol: number, endRow: number, endCol: number },
    range2: { startRow: number, startCol: number, endRow: number, endCol: number }
): boolean {
    return !(
        range1.endRow < range2.startRow ||
        range1.startRow > range2.endRow ||
        range1.endCol < range2.startCol ||
        range1.startCol > range2.endCol
    );
}
export async function createPivotChart({
    pivot_sheet_name,
    pivot_table_name,
    target_sheet,
    target_address,
    chart_name,
    chart_type,
    width,
    height
}: {
    pivot_table_name?: string,
    pivot_sheet_name?: string,
    target_sheet?: string,
    target_address?: string,
    chart_name?: string,
    chart_type?: string,
    width?: number,
    height?: number,
}) {
    return await Excel.run(async (context) => {
        try {
            const targetSheetName = target_sheet || pivot_sheet_name;
            // 检查目标sheet是否存在
            let targetSheet = context.workbook.worksheets.getItemOrNullObject(targetSheetName);
            await context.sync();
            if (targetSheet.isNullObject) {
                //创建新的sheet
                targetSheet = context.workbook.worksheets.add(targetSheetName);
                await context.sync();
            }
            const pivotSheet = context.workbook.worksheets.getItem(pivot_sheet_name);
            await context.sync();
            // 等待透视表数据完全加载
            await new Promise(resolve => setTimeout(resolve, 1000));

            const pivotTables = pivotSheet.pivotTables;
            pivotTables.load("items");

            // 第六次同步：加载透视表数据
            await context.sync();

            let chartLeft = 0;
            let chartTop = 0;
            const pivotTable0 = pivotTables.getItem(pivot_table_name);
            const pivotRange = pivotTable0.layout.getRange();
            pivotRange.load(["address", "left", "top", "width", "height", "values"]);

            // 第七次同步：加载透视表范围
            await context.sync();

            chartLeft = pivotRange.left; //+ pivotRange.width);
            chartTop = pivotRange.top + pivotRange.height;

            if (target_address) {
                const targetRange = targetSheet.getRange(target_address);
                targetRange.load(["left", "top"]);
                await context.sync();
                chartLeft = targetRange.left;
                chartTop = targetRange.top;
            }

            const chartTypeValue = chartMap[chart_type];
            if (!chartTypeValue) {
                console.warn(`Unsupported chart type: ${chart_type}`);
                return null;
            }

            const chart = targetSheet.charts.add(
                chartTypeValue,
                pivotRange,
                Excel.ChartSeriesBy.auto,
            );

            chart.title.text = chart_name;
            chart.left = chartLeft;
            chart.top = chartTop;
            chart.width = pixelsToPoints(width || 360);
            chart.height = pixelsToPoints(height || 240);

            // 第八次同步：确保所有图表创建完成
            await context.sync();

            const base64 = await chart.getImage(width || 600, height || 400, 'FitAndCenter')
            await context.sync();

            let chartImage = ({
                image: `data:image/jpeg;base64,${base64.value}`,
                title: chart.title.text,
            });


            // 最后激活工作表
            // pivotSheet.activate();

            await context.sync();

            return chartImage;

        } catch (error) {
            // console.error("Error in createPivotTable:", error);
            throw new Error("Error in create chart:" + error.message + '\n\n' + error.stack);
        }
    });
}

async function getPivotTableData({
    pivotSheetName = '',
    pivotTableName = '',
}: {
    pivotSheetName?: string,
    pivotTableName?: string,
}) {
    console.log('getPivotTableData', pivotSheetName, pivotTableName);
    return await Excel.run(async (context) => {
        try {
            const pivotSheet = context.workbook.worksheets.getItem(pivotSheetName);
            pivotSheet.activate();

            // 等待透视表数据完全加载
            await new Promise(resolve => setTimeout(resolve, 1000));

            const pivotTables = pivotSheet.pivotTables;
            pivotTables.load("items");
            await context.sync();
            console.log('pivotTables', pivotTables);
            const pivotTable0 = pivotTables.getItemOrNullObject(pivotTableName);
            await context.sync();
            if (pivotTable0.isNullObject) {
                console.error("Error in readPivotTableData:", "Pivot table not found");
                return null;
            }
            const pivotRange = pivotTable0.layout.getRange();
            pivotRange.load(["address", "values"]);
            await context.sync();
            return {
                values: pivotRange.values,
                address: pivotRange.address,
            };
        } catch (error) {
            console.error("Error in readPivotTableData:", error);
            throw new Error("Error in read pivot table data:" + error.message + '\n\n' + error.stack);
        }
    });
}

export async function createPivotTable({
    pivot_table_name = '',
    source_range = '',
    rows = [],
    columns = [],
    values = [],
    filters = [],
    target_sheet = '',
    target_address = ''
}: {
    pivot_table_name?: string,
    source_range?: string,
    target_sheet?: string,
    target_address?: string,
    rows?: number[],  // 1-based column index
    columns?: number[],  // 1-based column index
    values?: IValuesParams[],  // column property is 1-based index
    filters?: number[],  // 1-based column index
}): Promise<{
    pivotTableName?: string;
    values?: string[][];
    address?: string;
} | null> {

    const result = await createPivotSheet({
        pivot_table_name,
        source_range,
        rows,
        columns,
        values,
        filters,
        target_sheet,
        target_address
    });

    if (!result)
        return null;

    console.log('createPivotSheet', result);

    const data = await getPivotTableData({
        pivotSheetName: result.pivotSheetName,
        pivotTableName: result.pivotTableName,
    });

    return {
        pivotTableName: result.pivotTableName,
        values: data.values,
        address: data.address
    };
}

export async function getPivotTables({
    sheetName = ''
}: {
    sheetName?: string
}): Promise<{ pivotTableName: string, values?: string[][], address?: string }[]> {
    return await Excel.run(async (context) => {
        const sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
        await context.sync();
        if (sheet.isNullObject) {
            return [];
        }
        const pivotTables = sheet.pivotTables;
        pivotTables.load("items");
        await context.sync();
        const items = pivotTables.items;
        const result: { pivotTableName: string, values?: string[][], address?: string }[] = [];
        for (const item of items) {
            item.load('name');
            await context.sync();
            const data = await getPivotTableData({
                pivotSheetName: sheetName,
                pivotTableName: item.name,
            });
            result.push({
                pivotTableName: item.name,
                values: data.values,
                address: data.address,
            });
        }

        await context.sync();
        return result;
    });
}

export async function createSlicer({
    pivotTableName,
    pivotSheetName,
    fieldName,
    slicerName,
    position,
    targetSheetName
}: {
    pivotTableName: string,
    pivotSheetName: string,
    fieldName: string,
    slicerName?: string,
    position?: {
        left?: number,
        top?: number
    },
    targetSheetName?: string
}): Promise<{ slicerName: string, position?: { left: number, top: number } }> {
    console.log('createSlicer', pivotTableName, pivotSheetName, fieldName, slicerName, position, targetSheetName);
    try {
        return await Excel.run(async (context) => {
            try {
                // Get the worksheet containing the pivot table
                const pivotSheet = context.workbook.worksheets.getItem(pivotSheetName);

                // Get the target worksheet for the slicer
                let targetSheet = pivotSheet;
                if (targetSheetName) {
                    targetSheet = context.workbook.worksheets.getItemOrNullObject(targetSheetName);
                    await context.sync();
                    if (targetSheet.isNullObject) {
                        targetSheet = context.workbook.worksheets.add(targetSheetName);
                        await context.sync();
                    }
                }

                // Get the pivot table
                const pivotTable = pivotSheet.pivotTables.getItemOrNullObject(pivotTableName);
                await context.sync();
                if (pivotTable.isNullObject) {
                    throw new Error(`Pivot table "${pivotTableName}" not found in sheet "${pivotSheetName}"`);
                }
                pivotTable.load('name');
                await context.sync();
                // Generate a unique slicer name if not provided
                let finalSlicerName = slicerName || `Slicer_${fieldName}`;

                // Get all slicers in the workbook to check for name conflicts
                const slicers = context.workbook.slicers;
                slicers.load('items/name');
                await context.sync();

                // Ensure unique slicer name
                let nameIndex = 1;
                let nameExists = slicers.items.some(s => s.name === finalSlicerName);
                while (nameExists) {
                    finalSlicerName = `${slicerName || `Slicer_${fieldName}`}_${nameIndex}`;
                    nameExists = slicers.items.some(s => s.name === finalSlicerName);
                    nameIndex++;
                }

                // Create the slicer
                const slicer = targetSheet.slicers.add(
                    pivotTable,
                    fieldName
                );

                slicer.name = finalSlicerName;
                await context.sync();

                // Set position if provided
                let slicerPosition: { left: number, top: number } | undefined;
                if (position) {
                    if (position.left !== undefined) {
                        slicer.left = position.left;
                    }
                    if (position.top !== undefined) {
                        slicer.top = position.top;
                    }
                    slicerPosition = {
                        left: position.left || 0,
                        top: position.top || 0
                    };
                } else {
                    // Get pivot table position to place slicer next to it
                    const pivotRange = pivotTable.layout.getRange();
                    pivotRange.load(['left', 'top', 'width']);
                    await context.sync();

                    // Place slicer to the right of the pivot table
                    slicer.left = pivotRange.left + pivotRange.width + 20;
                    slicer.top = pivotRange.top;

                    slicerPosition = {
                        left: pivotRange.left + pivotRange.width + 20,
                        top: pivotRange.top
                    };
                }

                slicer.load('name');
                await context.sync();

                return {
                    slicerName: slicer.name,
                    position: slicerPosition
                };
            } catch (error) {
                console.error("Error in createSlicer:", error);
                throw new Error("Error in create slicer: " + error.message + '\n\n' + error.stack);
            }
        });
    } catch (error) {
        console.error("Error in createSlicer:", error);
        throw new Error("Error in create slicer: " + error.message + '\n\n' + error.stack);
    }
}

export const openDialog = async (fullUrl: string, options: any = {}, callback?: (result: any) => void): Promise<void> => {
    const { height = 60, width = 30 } = options;
    let loginDialog: Office.Dialog;
    Office.context.ui.displayDialogAsync(fullUrl, { height, width }, function (result) {
        console.log("Dialog has initialized. Wiring up events");
        loginDialog = result.value;
        loginDialog.addEventHandler(Office.EventType.DialogMessageReceived, (event: {
            message: string;
            origin: string;
        }) => {

            loginDialog.close();
            if (callback) {
                callback(event.message);
            }
        });
    });
}

