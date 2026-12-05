/// <reference types="et-jsapi-declare" />

import { DataValidationColConfig, ITableOption } from "chat-list/types/api/sheet";
import { columnNum2letter, pixelsToPoints, transposeArray } from './utils'
import { DOMAIN_NAME } from './constants'
import { runCode } from './code'
import { arrayToMarkdownTable } from 'chat-list/utils/common'
import WpsEnum from "./wps-enum";

// import { ExcelScript } from '@microsoft/office-scripts-excel';

// Ensure `wps` is globally accessible
declare const wps: {
    EtApplication: () => typeof window.Application;
    FileSystem: any;
    ApiEvent: any;
};

function getRange(sheet: any, startRow: number, startCol: number, rowCount: number, colCount: number) {
    // 计算结束行和结束列
    const endRow = startRow + rowCount - 1;
    const endCol = startCol + colCount - 1;

    // 使用Cells创建范围
    return sheet.Range(sheet.Cells.Item(startRow, startCol), sheet.Cells.Item(endRow, endCol));
}

export const formatTable = async (options: ITableOption, sheetName?: string, address?: string) => {
    const app = wps.EtApplication();
    let sheet;
    if (sheetName) {
        try {
            sheet = app.Worksheets.Item(sheetName);
        } catch (e) {
            sheet = app.ActiveSheet;
        }
    } else {
        sheet = app.ActiveSheet;
    }

    let range;
    let addr = address;
    if (!addr) {
        addr = await getRangeA1Notation(sheetName || "");
    }

    if (addr) {
        if (addr.indexOf('!') > 0) {
            addr = addr.split('!')[1];
        }
        try {
            range = sheet.Range(addr);
        } catch (e) {
            range = app.Selection;
        }
    } else {
        range = app.Selection;
    }

    const startRow = range.Row;
    const startColumn = range.Column;
    const rowNum = range.Rows.Count;
    const colNum = range.Columns.Count;

    formatTableByRange(startRow, startColumn, rowNum, colNum, options, sheetName || "");

    return Promise.resolve(null);
}


/**
 * 激活指定名称的工作表，并可选择性地选中指定的数据区域
 * @param {string} sheetName - 要激活的工作表名称
 * @param {string} [dataRange] - 可选的数据区域范围，格式如"A1:B10"或"Sheet1!A1:B10"
 * @returns {Promise<void>}
 */
export const activeSheet = (sheetName: string, dataRange: any) => {
    return new Promise((resolve, reject) => {
        try {
            // 获取WPS应用程序实例
            let wpsApp = wps.EtApplication();
            let workbook = wpsApp.ActiveWorkbook;

            if (!workbook) {
                throw new Error("没有打开的工作簿");
            }

            // 获取所有工作表
            let sheets = workbook.Worksheets;

            // 尝试获取指定名称的工作表
            let sheet;
            try {
                sheet = sheets.Item(sheetName);
            } catch (e) {
                console.error(`找不到名为 "${sheetName}" 的工作表`, e);
                throw new Error(`找不到工作表 "${sheetName}"`);
            }

            // 激活工作表
            sheet.Activate();
            console.log(`已激活工作表 "${sheetName}"`);

            // 如果指定了数据区域，则选中该区域
            if (dataRange) {
                // 处理数据区域格式，移除可能包含的工作表名称部分
                let addr = dataRange;
                if (dataRange.indexOf('!') > 0) {
                    addr = dataRange.split('!')[1];
                }

                console.log('activeSheet', sheetName, addr);

                // 获取指定区域并选中
                try {
                    const range = sheet.Range(addr);
                    range.Select();
                    console.log(`已选中区域 "${addr}"`);
                } catch (e) {
                    console.error(`选择区域 "${addr}" 失败`, e);
                    // 即使选择区域失败，工作表激活已成功，所以不抛出异常
                }
            }

            resolve(null);
        } catch (error) {
            console.error("激活工作表错误:", error);
            reject(error);
        }
    });
};

/**
 * 初始化WPS表格
 * @param {string} name - 表格名称
 * @param {string[]} [titles] - 表头标题数组
 * @param {object} [options={}] - 表格选项
 * @param {boolean} [options.active] - 是否激活该表格
 * @returns {Promise<string>} - 返回表格名称
 */
export const initSheet = async (name: string, titles: string[] = [], options = {
    active: false
}) => {
    return new Promise((resolve, reject) => {
        try {
            // 获取当前应用程序
            let wpsApp = wps.EtApplication();
            // 获取所有工作表
            let workbook: any = wpsApp.ActiveWorkbook;

            if (!workbook) {
                // 如果没有活动的工作簿，则创建一个新的
                workbook = wpsApp.Workbooks.Add();
            }

            let sheets = workbook.Worksheets;
            let tarSheet: any;

            if (!name) {
                // 如果没有指定名称，添加一个新的工作表
                tarSheet = sheets.Add();
                // WPS中Add方法添加的工作表会自动成为活动工作表，不需要额外激活
            }
            // else {
            //     // 检查是否已存在同名工作表
            //     let sheetExists = false;

            //     try {
            //         // 尝试获取已存在的表格
            //         tarSheet = sheets.Item(name);
            //         if (tarSheet) {
            //             sheetExists = true;
            //         }
            //     } catch (e) {
            //         // 表格不存在，捕获异常
            //         sheetExists = false;
            //     }

            //     if (sheetExists) {
            //         // 已存在同名表格，创建一个新的表格
            //         tarSheet = sheets.Add()
            //     } else {
            //         // 不存在同名表格，创建指定名称的表格
            //         tarSheet = sheets.Add();
            //         tarSheet.Name = name;
            //     }
            // }
            // 激活工作表（如果需要）
            if (options.active) {
                tarSheet.Activate();
            }

            // 添加表头标题
            if (titles && titles.length > 0) {
                // 在WPS中单独设置每个单元格的值
                for (let i = 0; i < titles.length; i++) {
                    try {
                        // 使用官方文档推荐的方式设置单元格值
                        // 行号固定为1（第一行），列号为i+1（从1开始）
                        tarSheet.Cells.Item(1, i + 1).Value2 = titles[i];
                    } catch (err) {
                        console.error(`设置标题 "${titles[i]}" 时出错:`, err);
                    }
                }

                // 格式化表格
                formatTableByRange(1, 1, 5, titles.length, options, tarSheet.Name);
            }

            resolve(tarSheet.Name);
        } catch (error) {
            reject(error);
        }
    });
};

/**
 * 格式化表格
 * @param row 起始行
 * @param col 起始列
 * @param rowNum 行数
 * @param colNum 列数
 * @param options 选项
 * @param sheetName sheet 名称
 * @returns 
 */
export const formatTableByRange = async (row: number, col: number, rowNum: number, colNum: number, options = {}, sheetName: string) => {
    return new Promise((resolve, reject) => {
        try {

            // 获取WPS应用程序实例
            let wpsApp = wps.EtApplication();
            let workbook = wpsApp.ActiveWorkbook;

            // 获取目标工作表
            let tarSheet;
            if (sheetName) {
                try {
                    tarSheet = workbook.Worksheets.Item(sheetName);
                } catch (e) {
                    // 如果指定的工作表不存在，使用活动工作表
                    tarSheet = workbook.ActiveSheet;
                }
            } else {
                tarSheet = workbook.ActiveSheet;
            }

            // 激活目标工作表
            tarSheet.Activate();

            // 获取要格式化的数据范围
            let dataRange = getRange(tarSheet, row, col, rowNum, colNum);

            // 创建表格
            let tableObj = tarSheet.ListObjects.Add(1, dataRange, null, 1); // 1=xlSrcRange, 1=xlYes (表示有标题行)

            // 自适应列宽和行高（WPS不一定支持这个功能，这里尝试实现）
            try {
                // 对于WPS，尝试使用 AutoFit 方法
                dataRange.Columns.AutoFit();
                dataRange.Rows.AutoFit();
            } catch (e) {
                console.log("自适应列宽行高失败，可能不支持此功能", e);
            }

            resolve(null);
        } catch (error) {
            console.error("格式化表格错误:", error);
            reject(error);
        }
    });
};

/**
 * 复制工作表
 * @param {string} sourceSheet - 源工作表名称
 * @param {string} targetSheet - 目标工作表名称
 * @returns {Promise<string>} - 返回新工作表的名称
 */
export async function copySheet(sourceSheet: string, targetSheet: string) {
    try {
        const application = wps.EtApplication();
        const workbook = application.ActiveWorkbook;

        const sheetToCopy = workbook.Worksheets.Item(sourceSheet);

        let tarSheet = null;
        try {
            tarSheet = workbook.Worksheets.Item(targetSheet);
        } catch (e) {
            tarSheet = null;
        }

        // 执行复制
        sheetToCopy.Copy(undefined, sheetToCopy);

        // 获取新 sheet
        const copiedSheet = application.ActiveSheet;

        if (!tarSheet) {
            try {
                copiedSheet.Name = targetSheet;
            } catch (e) {
                console.warn("重命名失败:", e);
            }
            return copiedSheet.Name;
        } else {
            return copiedSheet.Name;
        }

    } catch (error) {
        console.error("复制工作表时出错:", error);
        throw error;
    }
}

export const setDataValidationAfterRow = async (rowIndex: number, colConfigs: DataValidationColConfig[], urls: string[], sheetName?: string, address?: string) => {
    return new Promise((resolve, reject) => {
        try {
            const app = wps.EtApplication();
            let sheet;
            if (sheetName) {
                try {
                    sheet = app.Worksheets.Item(sheetName);
                } catch (e) {
                    sheet = app.ActiveSheet;
                }
            } else {
                sheet = app.ActiveSheet;
            }

            let range;
            if (address) {
                try {
                    range = sheet.Range(address);
                } catch (e) {
                    range = sheet.UsedRange;
                }
            } else {
                range = sheet.UsedRange;
            }

            const lastRow = range.Row + range.Rows.Count - 1;
            const startRow = rowIndex + 1;

            for (const { col, type, options } of colConfigs) {
                let targetDetailRange;

                if (address) {
                    // Relative to the address range
                    const r = range.Row + rowIndex;
                    const c = range.Column + col;
                    const h = Math.max(range.Rows.Count - rowIndex, 1);
                    targetDetailRange = getRange(sheet, r, c, h, 1);
                } else {
                    const h = Math.max(lastRow - rowIndex, 5);
                    targetDetailRange = getRange(sheet, startRow, col + 1, h, 1);
                }

                if (type === 'string' && options.length > 0) {
                    const validation = targetDetailRange.Validation;
                    validation.Delete();
                    // xlValidateList = 3, xlValidAlertStop = 1, xlBetween = 1
                    validation.Add(3, 1, 1, options.join(','));
                    validation.InCellDropdown = true;
                } else if (type === 'boolean') {
                    const validation = targetDetailRange.Validation;
                    validation.Delete();
                    validation.Add(3, 1, 1, "Yes,No");
                    validation.InCellDropdown = true;
                }
            }
            resolve(null);
        } catch (e) {
            console.error(e);
            resolve(null);
        }
    });
}

export const getValues = async (
    limit?: number,
    sheetName = '',
    options: { range: 'default' | 'all'; includeFormulas?: boolean } = { range: 'default' }
): Promise<string> => {
    try {
        const app = wps.EtApplication();

        let sheet = app.ActiveSheet;
        if (sheetName) {
            sheet = app.Worksheets.Item(sheetName);
        }

        let range: any = null;

        if (options.range === 'default') {
            const selection = app.Selection as any;
            if (selection.Rows.Count > 1 || selection.Columns.Count > 1) {
                if (!sheetName || selection.Worksheet.Name === sheetName) {
                    range = selection;
                }
            }
            if (!range) {
                range = sheet.UsedRange;
            }
        } else if (options.range === 'all') {
            range = sheet.UsedRange;
        }

        const rowCount = range.Rows.Count;
        const columnCount = range.Columns.Count;
        const maxRow = limit ? Math.min(limit, rowCount) : rowCount;

        const values = [];
        for (let i = 1; i <= maxRow; i++) {
            const row = [];
            for (let j = 1; j <= columnCount; j++) {
                const cell = range.Cells.Item(i, j);

                if (options.includeFormulas) {
                    const formula = cell.Formula;
                    // 有公式：返回 "eq:=SUM(A1:A3)"
                    if (typeof formula === 'string' && formula.startsWith('=')) {
                        row.push('eq:' + formula);
                        continue;
                    }
                }

                // 无公式或不需要公式：返回原始值
                row.push(cell.Value2 !== undefined ? cell.Value2 : '');
            }
            values.push(row);
        }

        return JSON.stringify(values);
    } catch (error) {
        console.error('获取数据时发生错误:', error);
        return JSON.stringify([]);
    }
};

export const setValues = async (values: string[][], sheetName?: string, address?: string) => {
    try {
        // 获取WPS应用程序实例
        const app = wps.EtApplication();

        // 获取目标工作表
        let tarSheet;
        if (sheetName) {
            try {
                tarSheet = app.Worksheets.Item(sheetName);
            } catch (e) {
                console.log("指定的工作表不存在：", sheetName);
                return;
            }
        } else {
            tarSheet = app.ActiveSheet;
        }

        let startRow = 1, startColumn = 1;

        if (address) {
            try {
                // 如果提供了地址，使用该地址作为起始点
                const range = tarSheet.Range(address);
                startRow = range.Row;
                startColumn = range.Column;
                // 如果地址只指定了起始点（例如 "A1"），我们继续使用 values 的维度
                // 如果地址是区域（例如 "A1:B2"），我们仍然从左上角开始填充，
                // WPS 中通常可以直接赋值给区域，但为了兼容现有的循环逻辑，我们只取起始点
            } catch (e) {
                console.error(" Invalid address: " + address);
            }
        } else {
            // 获取选中的区域
            const selection = app.Selection as any;

            // 检查当前选区是否在目标工作表上
            if (!selection.Parent || selection.Parent.Name === tarSheet.Name) {
                if (selection.Rows.Count > 0 && selection.Columns.Count > 0) {
                    // 获取选中区域的起始位置
                    startRow = selection.Row;
                    startColumn = selection.Column;
                } else {
                    // 如果没有选中区域，从A1开始
                    startRow = 1;
                    startColumn = 1;
                }
            }
        }

        const numRows = values.length;
        const numColumns = values[0] ? values[0].length : 0;

        if (numRows > 0 && numColumns > 0) {
            // 获取目标范围
            const dataRange = tarSheet.Range(
                tarSheet.Cells.Item(startRow, startColumn),
                tarSheet.Cells.Item(startRow + numRows - 1, startColumn + numColumns - 1)
            );

            // 遍历填充数据
            for (let i = 0; i < numRows; i++) {
                for (let j = 0; j < numColumns; j++) {
                    const cell = tarSheet.Cells.Item(startRow + i, startColumn + j) as any;
                    const val = values[i][j];

                    if (typeof val === 'string') {
                        if (val.startsWith('eq:=')) {
                            cell.Formula = val.substring(3);
                        } else if (val.startsWith('=')) {
                            cell.Formula = val;
                        } else {
                            cell.Value2 = val;
                        }
                    } else {
                        cell.Value2 = val;
                    }
                }
            }

            // 选中填充的区域
            dataRange.Select();
        }

        return true;
    } catch (err) {
        console.log("设置数据时发生错误:", err);
        return false;
    }
}

export const getRangeA1Notation = async (sheetName: string) => {
    // 获取当前活动的工作簿
    const workbook = wps.EtApplication().ActiveWorkbook;
    if (!workbook) {
        return "";
    }

    // 获取当前活动的工作表
    const activeSheet = workbook.ActiveSheet;

    // 检查是否指定了工作表名，且不是当前工作表
    if (sheetName && activeSheet.Name !== sheetName) {
        let targetSheet = null;

        // 尝试获取指定名称的工作表
        try {
            targetSheet = workbook.Worksheets.Item(sheetName);
        } catch (e) {
            // 工作表不存在
            return "";
        }

        // 获取目标工作表的已使用区域
        if (targetSheet) {
            const usedRange = targetSheet.UsedRange as any;
            const address = usedRange.Address();
            // 分离工作表名和单元格引用
            const a1Notation = address;//.split('!')[1];
            return a1Notation;
        } else {
            return "";
        }
    }

    // 获取当前选定区域
    const selection = wps.EtApplication().Selection as any;

    // 检查选区是否为多个单元格
    if (selection.Rows.Count > 1 || selection.Columns.Count > 1) {
        const address = selection.Address();
        // 分离工作表名和单元格引用
        const a1Notation = address;//.split('!')[1];
        return a1Notation;
    } else {
        // 如果只选择了一个单元格，则返回整个已使用区域
        const usedRange = activeSheet.UsedRange as any;
        const address = usedRange.Address();
        // 分离工作表名和单元格引用
        const a1Notation = address;//.split('!')[1];
        return a1Notation;
    }

};

export const setFormula = async (formula: string) => {

    // 获取当前选定的单元格范围
    const selectedRange = wps.EtApplication().Selection as any;

    // 设置公式，WPS中公式前需要加等号
    // 检查公式是否已经包含等号开头
    const formulaToSet = formula.startsWith('=') ? formula : `=${formula}`;

    // 设置选定范围的公式
    selectedRange.Formula = formulaToSet;
};

/**
 * 获取表格区域的行列信息
 * @param {string} [sheetName] - 可选，工作表名称
 * @param {string} [rangeAddress] - 可选，单元格区域地址
 * @returns {Promise<{ row: number, col: number, rowNum: number, colNum: number }>} - 返回区域的起始行列和行列数
 */
export const getRowColNum = async (sheetName?: string, rangeAddress?: string) => {
    return new Promise((resolve, reject) => {
        try {
            // 获取应用实例
            const app = wps.EtApplication();
            if (!app) {
                reject(new Error("无法获取WPS应用实例"));
                return;
            }

            // 确保应用打开且处于表格模式
            if (!app.Workbooks || app.Workbooks.Count < 1) {
                reject(new Error("没有打开的工作簿"));
                return;
            }

            const wb = app.ActiveWorkbook;

            // 获取工作表
            let sheet;
            if (sheetName) {
                try {
                    sheet = wb.Worksheets.Item(sheetName);
                } catch (e) {
                    // 指定工作表不存在
                    sheet = null;
                }
            }

            if (!sheet) {
                sheet = wb.ActiveSheet;
            }

            let selectedRange: any;
            if (rangeAddress) {
                try {
                    selectedRange = sheet.Range(rangeAddress);
                } catch (e) {
                    reject(new Error("无效的单元格地址"));
                    return;
                }
            } else {
                selectedRange = app.Selection;

                // 如果选择不是Range类型，则获取当前活动单元格
                if (!selectedRange || !selectedRange.Rows) {
                    selectedRange = sheet.UsedRange;
                }
            }

            let address;
            if (selectedRange.Rows.Count > 1 || selectedRange.Columns.Count > 1) {
                // 如果选中的是一个区域
                address = selectedRange.Address();

                // 如果地址包含工作表名，则移除工作表名部分
                if (address.includes('!')) {
                    const parts = address.split('!');
                    if (!sheetName || parts[0].replace(/'/g, '') === sheetName) {
                        address = parts[1];
                    }
                }
            }

            if (!address) {
                // 如果没有选中区域，则获取已使用区域
                selectedRange = sheet.UsedRange as any;;
                address = selectedRange.Address();

                // 移除工作表名部分
                if (address.includes('!')) {
                    address = address.split('!')[1];
                }
            }

            const range = sheet.Range(address);

            // 在WPS中，行列索引从1开始
            const result = {
                row: range.Row,
                col: range.Column,
                rowNum: range.Rows.Count,
                colNum: range.Columns.Count
            };

            resolve(result);
        } catch (error) {
            reject(error);
        }
    });
};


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

/**
 * 在当前选中位置插入图片
 * @param {string} base64Data - base64格式的图片数据URL
 * @param {number} [width] - 图片宽度（磅值），默认300
 * @param {number} [height] - 图片高度（磅值），默认200
 * @returns {Promise<string>} - 返回操作结果信息
 */
export const insertImage = async (
    base64Data,
    width = 300,
    height = 200
) => {
    try {
        // 1. 解析Base64数据
        const parts = base64Data.split(';base64,');
        const contentType = parts[0].split(':')[1];
        const extension = getExtensionFromMimeType(contentType);

        // 2. 获取保存路径
        const app = wps.EtApplication();
        let tempDir;

        try {
            // 尝试使用活动工作簿的路径
            tempDir = app.ActiveWorkbook.Path;
            if (!tempDir) {
                tempDir = await wps.FileSystem.tmpdir();
            }
        } catch (e) {
            tempDir = await wps.FileSystem.tmpdir();
        }

        const tempFilePath = `${tempDir}/wps_temp_img_${Date.now()}.${extension}`;
        console.log(tempFilePath);
        // 3. 确保目录存在
        try {
            await wps.FileSystem.mkdirSync(tempDir);
        } catch (e) {
            console.log("创建目录失败:", e);
            // 目录已存在或其他非致命错误可以忽略
        }

        // 4. 将Base64转换为二进制数据
        const binaryStr = atob(parts[1]);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
        }

        let binaryString = '';
        bytes.forEach(byte => {
            binaryString += String.fromCharCode(byte);
        });

        await wps.FileSystem.writeAsBinaryString(tempFilePath, binaryString);

        // 5. 插入图片到Excel
        // 获取当前选中区域
        const selection = app.Selection;
        const sheet = app.ActiveSheet;

        // 获取选中区域的左上角位置
        const left = selection.Left;
        const top = selection.Top;

        // 插入图片
        const picture = sheet.Shapes.AddPicture(
            tempFilePath,
            0,      // 链接到文件
            0,      // 保存到文档
            left,   // 左边位置
            top,    // 顶部位置
            width,  // 宽度
            height  // 高度
        );

        // 6. 延迟删除临时文件
        setTimeout(async () => {
            try {
                await wps.FileSystem.Remove(tempFilePath);
            } catch (e) {
                console.warn("删除临时文件失败:", e);
            }
        }, 5000);

        return "图片插入成功";
    } catch (error: any) {
        console.error("插入Base64图片失败:", error);
        return "插入图片失败: " + error.message;
    }
};

/**
 * 根据MIME类型获取文件扩展名
 * @param {string} mimeType - MIME类型
 * @returns {string} - 文件扩展名
 */
function getExtensionFromMimeType(mimeType: string): string {
    const mimeToExt = {
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/gif': 'gif',
        'image/bmp': 'bmp',
        'image/webp': 'webp',
        'image/svg+xml': 'svg'
    };

    return mimeToExt[mimeType] || 'png'; // 默认为png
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


/**
 * 插入文本到当前选定的单元格位置
 * @param {string} text - 要插入的文本内容
 * @returns {Promise} - 操作完成的Promise
 */
export const insertText = async (text: string) => {

    // 创建二维数组值
    const values = [[text]];

    // 获取当前工作簿
    const workbook = wps.EtApplication().ActiveWorkbook;

    // 获取当前活动工作表
    const tarSheet = workbook.ActiveSheet;

    // 获取当前选定范围
    const range = wps.EtApplication().Selection as any;

    // 获取选定范围的起始位置
    let startRow = range.Row;
    let startColumn = range.Column;

    // 计算数据范围的大小
    const numRows = values.length;
    const numColumns = values[0].length;

    // 获取要填充的单元格范围
    if (numRows > 0 && numColumns > 0) {
        // WPS中没有直接设置二维数组的特性，需要逐个设置单元格
        for (let i = 0; i < numRows; i++) {
            for (let j = 0; j < numColumns; j++) {
                const cell = tarSheet.Cells.Item(startRow + i, startColumn + j) as any;
                cell.Value2 = values[i][j];
            }
        }
    }

};


export const insertTable = async (values: string[][], options: ITableOption) => {
    await setValues(values);
    await formatTable(options);
}

/**
 * 在指定位置插入数据数组
 * @param {number} row - 起始行号（从1开始）
 * @param {number} col - 起始列号（从1开始）
 * @param {string[][]} dataArray - 要插入的二维数据数组
 * @returns {Promise<void>}
 */
export const insertRows = async (row: number, col: number, dataArray: string[][]) => {
    return new Promise((resolve, reject) => {
        try {
            // 检查数据数组有效性
            const newRowNum = dataArray.length;
            if (!newRowNum) {
                resolve(null);
                return;
            }

            // 获取WPS应用实例
            if (!wps || !wps.EtApplication()) {
                reject(new Error("无法获取WPS应用实例"));
                return;
            }

            const app = wps.EtApplication();
            if (!app) {
                reject(new Error("无法获取WPS应用实例"));
                return;
            }

            // 确保应用打开且处于表格模式
            if (!app.Workbooks || app.Workbooks.Count < 1) {
                reject(new Error("没有打开的工作簿"));
                return;
            }

            const wb = app.ActiveWorkbook;
            const sheet = wb.ActiveSheet;

            const startRow = row;
            const startColumn = col;
            const numRows = dataArray.length;
            const numColumns = dataArray[0].length;

            // 获取目标区域
            const dataRange = getRange(sheet, startRow, startColumn, numRows, numColumns);

            // 将数据填充到区域
            fillRangeWithData(dataRange, dataArray);

            resolve(null);
        } catch (error) {
            reject(error);
        }
    });
};

/**
 * 将二维数组填充到指定区域
 * @param {object} range - 目标区域
 * @param {string[][]} dataArray - 要填充的数据数组
 */
function fillRangeWithData(range, dataArray) {
    const numRows = dataArray.length;
    const numColumns = dataArray[0].length;

    // WPS中需要逐个单元格设置值
    for (let i = 0; i < numRows; i++) {
        for (let j = 0; j < numColumns; j++) {
            // 注意：在WPS API中，单元格索引从1开始
            const cell = range.Cells.Item(i + 1, j + 1);
            cell.Value2 = dataArray[i][j];
        }
    }
}

/**
 * 在工作表已使用区域的末尾添加数据行
 * @param {string[][]} dataArray - 要添加的二维数据数组
 * @returns {Promise<void>}
 */
export const appendRows = async (dataArray = []) => {
    return new Promise(async (resolve, reject) => {
        try {
            // 检查数据数组有效性
            const newRowNum = dataArray.length;
            if (!newRowNum) {
                resolve(null);
                return;
            }

            // 获取WPS应用实例
            if (!wps || !wps.EtApplication()) {
                reject(new Error("无法获取WPS应用实例"));
                return;
            }

            const app = wps.EtApplication();
            if (!app) {
                reject(new Error("无法获取WPS应用实例"));
                return;
            }

            // 确保应用打开且处于表格模式
            if (!app.Workbooks || app.Workbooks.Count < 1) {
                reject(new Error("没有打开的工作簿"));
                return;
            }

            const wb = app.ActiveWorkbook;
            const sheet = wb.ActiveSheet;

            // 获取已使用区域
            let dataRange: any = app.Selection;
            if (!dataRange || !dataRange.Rows) {
                dataRange = sheet.UsedRange;
            }
            // 如果工作表为空，从第一行第一列开始
            if (dataRange.Rows.Count === 1 &&
                dataRange.Columns.Count === 1 &&
                dataRange.Cells.Item(1, 1).Value2 === null) {
                // 工作表为空的情况，从第一行第一列开始
                await insertRows(1, 1, dataArray);
            } else {
                // 工作表不为空，从最后一行之后开始
                const lastRow = dataRange.Row + dataRange.Rows.Count;
                const startCol = dataRange.Column; // WPS中列号从1开始

                await insertRows(lastRow, startCol, dataArray);
            }

            resolve(null);
        } catch (error) {
            reject(error);
        }
    });
};


export async function highlightRowsWithColor(rowsToHighlight: number[] = [], highlightColor = '#f6b26b') {
    // try {
    //     await Excel.run(async (context) => {
    //         const sheet = context.workbook.worksheets.getActiveWorksheet();

    //         // 清除之前的高亮
    //         // sheet.getRange().format.fill.clear();
    //         const usedRange = sheet.getUsedRange(true);
    //         // usedRange.format.fill.clear();
    //         usedRange.load(['columnCount'])
    //         await context.sync();
    //         // 遍历每一行，如果行号在 rowsToHighlight 中，则高亮该行
    //         rowsToHighlight.forEach(async (row) => {
    //             debugger;
    //             const range = sheet.getRangeByIndexes(row - 1, 0, 1, usedRange.columnCount);
    //             range.format.fill.color = highlightColor;
    //         });
    //         await context.sync();
    //     });
    // } catch (error) {
    //     console.error(error);
    // }
}

export async function clearHighlightRows() {
    // try {
    //     await Excel.run(async (context) => {
    //         const sheet = context.workbook.worksheets.getActiveWorksheet();
    //         // 清除之前的高亮
    //         sheet.getRange().format.fill.clear();
    //         await context.sync();
    //     });
    // } catch (error) {
    //     console.error(error);
    // }
}

/**
 * 选区事件共享状态：
 * - 所有调用方共享同一个 WPS 事件回调，避免重复注册导致一次选区变化触发多份重活；
 * - 事件回调带节流，选区拖拽/连续变化时丢弃风暴期内的事件；
 * - 读取选区值时用一次批量 Value2 读取代替逐格跨进程调用，
 *   并限制最大单元格数量，防止整行/整列/全表选中时把 WPS 卡死。
 */
const SELECTION_EVENT_THROTTLE = 300; // 事件节流间隔(毫秒)
const MAX_SELECTION_CELLS = 512; // 超过该数量的选区只返回地址，不读取值

const selectionListeners = new Set<any>();
let selectionHandlerRegistered = false;
let selectionDispatchHandler: any = null;
let selectionThrottleTimer: any = null;

/**
 * 读取当前选区的地址和值(单次批量读取)
 */
const readSelectionInfo = (): { address: string, values: any[][] } | null => {
    const app = wps.EtApplication();
    if (!app) {
        return null;
    }
    const selection = app.Selection as any;
    if (!selection) {
        return null;
    }

    // 获取选择区域的地址
    const address = selection.Address();

    // 多区域选区(如按住Ctrl选择的多个区域)只返回地址，不读取值
    if (typeof address === 'string' && address.indexOf(',') > -1) {
        return { address, values: [] };
    }

    const rowCount = selection.Rows.Count;
    const colCount = selection.Columns.Count;

    // 选区过大时只返回地址，避免大批量读取卡住宿主进程
    if (rowCount * colCount > MAX_SELECTION_CELLS) {
        return { address, values: [] };
    }

    // 批量读取选区值：整个选区只有一次跨进程调用
    // 单个单元格时 Value2 是标量，多个单元格时是二维数组，统一归一化为二维数组
    const rawValue = selection.Value2;
    let values: any[][];
    if (Array.isArray(rawValue) && Array.isArray(rawValue[0])) {
        values = rawValue;
    } else if (Array.isArray(rawValue)) {
        values = [rawValue];
    } else {
        values = [[rawValue]];
    }

    return { address, values };
};

/**
 * 向所有监听者派发一次选区变化
 */
const dispatchSelectionChanged = () => {
    try {
        const info = readSelectionInfo();
        if (!info) {
            return;
        }
        selectionListeners.forEach((callback) => {
            try {
                callback(info);
            } catch (error) {
                console.error("处理选择变化回调出错:", error);
            }
        });
    } catch (error) {
        console.error("处理选择变化事件出错:", error);
    }
};

/**
 * WPS 选区变化事件入口(带节流：风暴期内只触发最后一次)
 */
const onSheetSelectionChanged = () => {
    if (selectionThrottleTimer) {
        return;
    }
    selectionThrottleTimer = setTimeout(() => {
        selectionThrottleTimer = null;
        dispatchSelectionChanged();
    }, SELECTION_EVENT_THROTTLE);
};

/**
 * 注册共享的 WPS 事件监听(仅注册一次)
 */
const ensureSelectionHandler = () => {
    if (selectionHandlerRegistered || !wps.ApiEvent) {
        return;
    }
    selectionDispatchHandler = onSheetSelectionChanged;
    wps.ApiEvent.AddApiEventListener("SheetSelectionChange", selectionDispatchHandler);
    selectionHandlerRegistered = true;
};

/**
 * 当没有任何监听者时，移除共享的 WPS 事件监听
 */
const teardownSelectionHandler = () => {
    if (!selectionHandlerRegistered) {
        return;
    }
    if (selectionListeners.size > 0) {
        return;
    }
    try {
        wps.ApiEvent.RemoveApiEventListener("SheetSelectionChange", selectionDispatchHandler);
    } catch (error) {
        // 忽略移除时的异常
    }
    if (selectionThrottleTimer) {
        clearTimeout(selectionThrottleTimer);
        selectionThrottleTimer = null;
    }
    selectionHandlerRegistered = false;
    selectionDispatchHandler = null;
};

/**
 * 在WPS中注册Excel选择事件监听
 * @param {Function} callback 选择变化时的回调函数，接收 { address, values } 作为参数
 *                            values 为批量读取的二维数组；选区过大或为多区域时为空数组
 * @returns {Function} 返回一个取消注册的函数
 */
export const registSelectEvent = async (callback) => {
    // 确保WPS已经初始化
    if (!wps.ApiEvent) {
        console.error("WPS API未正确加载");
        return () => { };
    }

    // 同一个回调只登记一次，避免重复注册
    if (selectionListeners.has(callback)) {
        return () => { };
    }

    selectionListeners.add(callback);
    ensureSelectionHandler();

    // 返回取消注册的函数
    return () => {
        selectionListeners.delete(callback);
        teardownSelectionHandler();
    };
};


export const runScript = runCode;


// getSheetInfo 结果短时缓存，选区连续变化时避免重复全量扫描
let sheetInfoCache: { key: string, time: number, data: any } | null = null;
const SHEET_INFO_CACHE_TTL = 1000;

/**
 * 获取工作簿中的表格信息
 * 为WPS API实现版本
 */
export async function getSheetInfo() {
    return new Promise((resolve, reject) => {
        try {
            // 获取WPS应用程序实例
            let Application = wps.EtApplication();
            if (!Application) {
                reject(new Error("无法获取WPS应用程序实例"));
                return;
            }

            // 获取当前活动的工作簿
            let workbook = Application.ActiveWorkbook;
            if (!workbook) {
                reject(new Error("无法获取活动的工作簿"));
                return;
            }

            // 获取所有工作表
            let sheets = workbook.Sheets;
            if (!sheets) {
                reject(new Error("无法获取工作表集合"));
                return;
            }

            // 获取活动的工作表
            let activeSheet = workbook.ActiveSheet;
            let current = activeSheet.Name;

            // 获取所有工作表名称
            let names = [];
            for (let i = 1; i <= sheets.Count; i++) {
                names.push(sheets.Item(i).Name);
            }

            // 获取选定的单元格区域
            let activeRange = Application.Selection as any;

            // 如果选择范围太小(仅一个单元格)，则使用整个已使用区域
            if (activeRange.Rows.Count <= 1 && activeRange.Columns.Count <= 1) {
                activeRange = activeSheet.UsedRange;
            }

            // 行列数只读取一次，避免循环内反复跨进程调用
            const activeRangeRows = activeRange.Rows.Count;
            const activeRangeCols = activeRange.Columns.Count;

            // 获取活动区域地址
            const activeSheetAddr = activeRange.Address();
            // 将地址格式化为"表名!地址"格式
            const addr = activeSheetAddr.indexOf('!') > -1 ?
                activeSheetAddr.split('!')[1] : activeSheetAddr;
            const activeRangeAddress = `${activeSheet.Name}!${addr}`;

            // 命中短时缓存时直接返回，避免连续选区变化时重复全量扫描
            const cacheKey = `${current}|${activeRangeAddress}|${sheets.Count}`;
            if (sheetInfoCache && sheetInfoCache.key === cacheKey &&
                Date.now() - sheetInfoCache.time < SHEET_INFO_CACHE_TTL) {
                resolve(sheetInfoCache.data);
                return;
            }

            // 用于存储各个表的信息
            let sheetInfo = [];

            // 处理每个工作表
            for (let i = 1; i <= sheets.Count; i++) {
                let sheet = sheets.Item(i);
                let range;

                // 如果是当前活动的工作表，使用之前确定的活动区域
                if (sheet.Name === activeSheet.Name && (activeRangeRows > 1 || activeRangeCols > 1)) {
                    range = activeRange;
                } else {
                    // 否则使用该表的已使用区域
                    range = sheet.UsedRange;
                }

                if (!range) {
                    continue;
                }

                // 行列数只读取一次，避免循环内反复跨进程调用
                const rangeRows = range.Rows.Count;
                const rangeCols = range.Columns.Count;
                if (rangeRows === 0 || rangeCols === 0) {
                    continue;
                }

                // 最多读取前10行、前50列，并用一次批量读取代替逐格跨进程调用
                const limitRows = 10;
                const limitCols = 50;
                const numRows = Math.min(rangeRows, limitRows);
                const numCols = Math.min(rangeCols, limitCols);

                let values: any[][];
                if (numRows === 1 && numCols === 1) {
                    const cellValue = range.Cells.Item(1, 1).Value2;
                    values = [[cellValue !== undefined && cellValue !== null ? cellValue : ""]];
                } else {
                    // 在工作表绝对坐标上构造一个小区域，单次批量读取前 numRows 行
                    const startRow = range.Row;
                    const startCol = range.Column;
                    const subRange = getRange(sheet, startRow, startCol, numRows, numCols);
                    const rawValue = subRange.Value2;
                    if (Array.isArray(rawValue) && Array.isArray(rawValue[0])) {
                        values = rawValue;
                    } else if (Array.isArray(rawValue)) {
                        values = [rawValue];
                    } else {
                        values = [[rawValue]];
                    }
                    // 空单元格统一替换为空字符串
                    values = values.map((row: any[]) => row.map((v: any) => (v === undefined || v === null ? "" : v)));
                }

                if (values.length === 0) continue;

                const rowStart = range.Row; // 1-based
                const colStart = range.Column - 1; // 0-based for columnNum2letter

                const rowCoords = Array.from({ length: values.length }, (_, k) => rowStart + k);
                const colCoords = Array.from({ length: values[0].length }, (_, k) => columnNum2letter(colStart + k));

                const valuesWithCoords = [
                    ['#', ...colCoords],
                    ...values.map((row, j) => [`${rowCoords[j]}`, ...row])
                ];

                const markdown = arrayToMarkdownTable(valuesWithCoords);

                let rangeAddr = range.Address();
                if (rangeAddr.indexOf('!') > -1) {
                    rangeAddr = rangeAddr.split('!')[1];
                }

                sheetInfo.push({
                    sheetName: sheet.Name,
                    first10Rows: markdown,
                    address: rangeAddr,
                    rowCount: rangeRows,
                    columnCount: rangeCols,
                    description: `Data range is ${rangeAddr}, first10Rows is the first 10 rows of data in the data range. The first row of values is column letters, the first item of each row is row number`
                });
            }
            // let fileName = workbook?.Name;
            // if (!fileName.endsWith('.xlsx') || !fileName.endsWith('.xls') || !fileName.endsWith('.xlsm')) {
            //     fileName = `${fileName}.xlsx`;
            // }
            // 返回结果
            const result = {
                fileName:'data.xlsx',
                filePath:`curren opened file, no real path, just use path:/input/data.xlsx in python.`,
                current,
                sheets: names,
                sheetInfo,
                activeRange: activeRangeAddress,
            };
            // 写入短时缓存
            sheetInfoCache = { key: cacheKey, time: Date.now(), data: result };
            resolve(result);
        } catch (error) {
            reject(error);
        }
    });
}


/**
 * 按区域获取单元格值
 * @param {number|string} rowOrA1Notation - 行号或A1表示法
 * @param {number} [column] - 列号（当使用行列索引时）
 * @param {number} [numRows] - 行数（当使用行列索引时）
 * @param {number} [numColumns] - 列数（当使用行列索引时）
 * @param {string} [sheetName] - 工作表名称
 * @returns {Promise<string>} - 返回JSON字符串表示的值数组
 */
export const getValuesByRange = async (rowOrA1Notation: string | number, column: number, numRows: number, numColumns: number, sheetName?: string) => {
    return new Promise((resolve, reject) => {
        try {
            // 获取当前工作簿
            const workbook = wps.EtApplication().ActiveWorkbook;
            if (!workbook) {
                reject("无法获取当前工作簿");
                return;
            }

            // 获取工作表
            let sheet;
            if (sheetName) {
                try {
                    // 尝试通过名称获取工作表
                    sheet = workbook.Worksheets.Item(sheetName);
                } catch (e) {
                    // 如果找不到指定名称的工作表，使用当前活动工作表
                    sheet = workbook.ActiveSheet;
                }
            } else {
                // 默认使用当前活动工作表
                sheet = workbook.ActiveSheet;
            }

            let range;
            if (typeof rowOrA1Notation === 'string') {
                // 使用A1表示法获取范围
                range = sheet.Range(rowOrA1Notation);
            } else if (typeof rowOrA1Notation === 'number') {
                // 使用行列索引获取范围
                // WPS的索引从1开始，所以不需要减1
                range = sheet.Range(
                    sheet.Cells.Item(rowOrA1Notation, column),
                    sheet.Cells.Item(rowOrA1Notation + numRows - 1, column + numColumns - 1)
                );
            } else {
                reject("无效的参数类型");
                return;
            }

            // 获取单元格值
            const values = [];
            for (let i = 1; i <= range.Rows.Count; i++) {
                const row = [];
                for (let j = 1; j <= range.Columns.Count; j++) {
                    // WPS中可以使用Cells(row, column)访问单元格
                    const cell = range.Cells.Item(i, j);
                    row.push(cell.Value2 !== undefined ? cell.Value2 : "");
                }
                values.push(row);
            }

            resolve(JSON.stringify(values));
        } catch (error: any) {
            reject(`获取单元格值失败: ${error.message}`);
        }
    });
};


/**
 * 按区域设置单元格值
 * @param {Array<Array<string>>} values - 要设置的值数组
 * @param {number|string} rowOrA1Notation - 行号或A1表示法
 * @param {number} [column] - 列号（当使用行列索引时）
 * @param {number} [numRows] - 行数（当使用行列索引时）
 * @param {number} [numColumns] - 列数（当使用行列索引时）
 * @param {string} [sheetName] - 工作表名称
 * @returns {Promise<void>}
 */
export const setValuesByRange = (values: string[][], rowOrA1Notation: string | number, column?: number, numRows?: number, numColumns?: number, sheetName?: string) => {
    return new Promise((resolve, reject) => {
        try {
            // 获取当前工作簿
            const workbook = wps.EtApplication().ActiveWorkbook;
            if (!workbook) {
                reject("无法获取当前工作簿");
                return;
            }

            // 获取工作表
            let sheet;
            if (sheetName) {
                try {
                    // 尝试通过名称获取工作表
                    sheet = workbook.Worksheets.Item(sheetName);
                } catch (e) {
                    // 如果找不到指定名称的工作表，使用当前活动工作表
                    sheet = workbook.ActiveSheet;
                }
            } else {
                // 默认使用当前活动工作表
                sheet = workbook.ActiveSheet;
            }

            if (!values || values.length === 0 || !values[0] || values[0].length === 0) {
                resolve(null);
                return;
            }

            const dataRows = values.length;
            const dataCols = values[0].length;

            let range;
            if (typeof rowOrA1Notation === 'string') {
                // 使用A1表示法获取起始范围，并根据数据维度扩展
                const tempRange = sheet.Range(rowOrA1Notation);
                const startRow = tempRange.Row;
                const startCol = tempRange.Column;
                range = sheet.Range(
                    sheet.Cells.Item(startRow, startCol),
                    sheet.Cells.Item(startRow + dataRows - 1, startCol + dataCols - 1)
                );
            } else if (typeof rowOrA1Notation === 'number') {
                // 使用行列索引获取范围
                const actualRows = (numRows && numRows > 0) ? Math.min(numRows, dataRows) : dataRows;
                const actualCols = (numColumns && numColumns > 0) ? Math.min(numColumns, dataCols) : dataCols;

                const startRow = rowOrA1Notation;
                const startCol = column || 1;

                range = sheet.Range(
                    sheet.Cells.Item(startRow, startCol),
                    sheet.Cells.Item(startRow + actualRows - 1, startCol + actualCols - 1)
                );
            } else {
                reject("无效的参数类型");
                return;
            }

            // 设置值
            // 逐个单元格设置以支持公式检测
            for (let i = 0; i < values.length; i++) {
                const row = values[i];
                if (i >= range.Rows.Count) break;

                for (let j = 0; j < row.length; j++) {
                    if (j >= range.Columns.Count) break;

                    const cell = range.Cells.Item(i + 1, j + 1) as any;
                    const val = row[j];
                    if (typeof val === 'string' && (val.startsWith('=') || val.startsWith('eq:='))) {
                        cell.Formula = val.startsWith('eq:=') ? val.substring(3) : val;
                    } else {
                        cell.Value2 = val;
                    }
                }
            }

            resolve(null);
        } catch (error: any) {
            reject(`设置单元格值失败: ${error.message}`);
        }
    });
};

/**
 * 获取当前选中区域的信息
 * @returns {Promise<Object>} 包含选中区域地址、值和位置信息的对象
 */
export const getActiveRange = async () => {
    return new Promise((resolve, reject) => {
        try {
            // 获取当前工作簿和工作表
            const app = wps.EtApplication();
            const workbook = app.ActiveWorkbook;
            if (!workbook) {
                reject("无法获取当前工作簿");
                return;
            }

            const sheet = workbook.ActiveSheet;
            if (!sheet) {
                reject("无法获取当前工作表");
                return;
            }

            // 获取选中区域
            const range = app.Selection as any;
            if (!range || !range.Address()) {
                reject("无法获取选中区域");
                return;
            }

            // 获取区域信息
            const address = range.Address();

            // 获取行列位置信息
            const row = range.Row;  // WPS中行索引从1开始
            const col = range.Column;  // WPS中列索引从1开始
            const rowNum = range.Rows.Count;
            const colNum = range.Columns.Count;

            // 获取区域中的值
            const values = [];
            for (let i = 1; i <= rowNum; i++) {
                const rowValues = [];
                for (let j = 1; j <= colNum; j++) {
                    const cell = range.Cells.Item(i, j);
                    rowValues.push(cell.Value2 !== undefined ? cell.Value2 : "");
                }
                values.push(rowValues);
            }

            resolve({
                address: address,
                values: values,
                row: row,
                col: col,
                rowNum: rowNum,
                colNum: colNum
            });
        } catch (error: any) {
            reject(`获取选中区域失败: ${error.message}`);
        }
    });
};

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

// WPS API 透视表实现
// WPS JavaScript API与Office JavaScript API有一些差异
// 以下代码根据WPS插件开发规范进行了适配

// 获取包含选中区域的透视表（如果存在的话）
export async function getPivotTableFromSelection(context) {
    try {
        const wpsApp = wps.EtApplication();
        const activeSheet = wpsApp.ActiveSheet;
        const selection = wpsApp.ActiveWindow.Selection;

        // 检查选中区域是否是透视表的一部分
        if (!selection.PivotTable) {
            return null;
        }

        // 在WPS中，如果选择区域是透视表的一部分，可以直接获取透视表对象
        const pivotTable = selection.PivotTable;

        // 返回透视表对象及其相关信息
        return {
            name: pivotTable.Name,
            rowFields: pivotTable.RowFields,
            columnFields: pivotTable.ColumnFields,
            dataFields: pivotTable.DataFields,
            pageFields: pivotTable.PageFields
        };
    } catch (error) {
        console.error("获取选中区域透视表时出错:", error);
        throw error;
    }
}


// WPS中的图表类型映射
const chartMap = {
    Area: WpsEnum.xlArea, // 面积图
    Bar: WpsEnum.xlBarClustered, // 簇状条形图
    Bubble: WpsEnum.xlBubble, // 气泡图
    Column: WpsEnum.xlColumnClustered, // 簇状柱形图
    Geo: -4151, // 使用雷达图代替区域地图(WPS可能不支持区域地图)
    Histogram: WpsEnum.xlColumnClustered, // 使用柱状图代替直方图(WPS可能不支持直方图)
    Radar: WpsEnum.xlRadar, // 雷达图
    Line: WpsEnum.xlLine, // 折线图
    Pie: WpsEnum.xlPie, // 饼图
    Scatter: WpsEnum.xlXYScatter, // 散点图
    Treemap: WpsEnum.xlPie, // 使用饼图代替树状图(WPS可能不支持树状图)
    Waterfall: WpsEnum.xlColumnClustered, // 使用柱状图代替瀑布图(WPS可能不支持瀑布图)
};


// 检查选中区域是否为透视表
export async function isSelectedRangePivotTable(context, dataRange) {
    const wpsApp = wps.EtApplication();
    const selection = dataRange || wpsApp.ActiveWindow.Selection;

    try {
        return selection.PivotTable !== null;
    } catch {
        return false;
    }
}

// 创建透视表工作表
export async function createPivotSheet({
    pivot_table_name = '',
    source_range = '',
    rows = [],
    columns = [],
    values = [],
    filters = [],
    target_sheet = '',  // 目标工作表名称
    target_address = 'A1',  // 目标位置地址
}: {
    pivot_table_name?: string;
    source_range?: string;
    rows?: number[];
    columns?: number[];
    values?: IValuesParams[];
    filters?: number[];
    target_sheet?: string;
    target_address?: string;
}): Promise<{
    pivotSheetName: string,
    pivotTableName: string,
    values: string[][],
    address: string
} | null> {
    try {
        const wpsApp = wps.EtApplication();

        if (!source_range) {
            throw new Error("源数据范围必须指定");
        }

        // 1. 初始化工作表和数据范围
        let sourceSheet;
        if (source_range.indexOf('!') > 0) {
            const sheetName = source_range.split('!')[0];
            try {
                sourceSheet = wpsApp.Worksheets.Item(sheetName);

            } catch (e) {
                throw new Error(`未找到工作表 ${sheetName}`);
            }
        } else {
            sourceSheet = wpsApp.ActiveSheet;
        }
        let address = source_range.indexOf('!') > 0 ? source_range.split('!')[1] : source_range;
        const dataRange = sourceSheet.Range(address);
        if (!dataRange || dataRange.Rows.Count === 0) {
            throw new Error("无效的数据范围 - 为空或未定义");
        }

        // 验证列索引
        const columnCount = dataRange.Columns.Count;
        const validateColumnIndex = (index: number, name: string) => {
            if (index < 1 || index > columnCount) {
                throw new Error(`无效的${name}索引: ${index}。列索引应在1和${columnCount}之间`);
            }
        };

        rows.forEach((index: number) => validateColumnIndex(index, '行'));
        columns.forEach((index: number) => validateColumnIndex(index, '列'));
        values.forEach((item: IValuesParams) => validateColumnIndex(item.column, '值'));
        filters.forEach((index: number) => validateColumnIndex(index, '筛选器'));

        // 2. 处理透视表创建
        let pivotSheet;
        let pivotTable;
        const isPivotTable = await isSelectedRangePivotTable(null, dataRange);
        let pivotTableName = pivot_table_name;

        if (isPivotTable) {
            // 如果选中的区域已经是透视表，则更新现有透视表
            pivotSheet = sourceSheet;
            pivotTable = dataRange.PivotTable;
        } else {
            // 检查是否指定了目标工作表
            if (target_sheet) {

                // 尝试获取指定的目标工作表
                pivotSheet = wpsApp.Worksheets.Item(target_sheet);
                if (!pivotSheet) {
                    // 如果目标工作表不存在，创建新工作表并使用指定名称
                    pivotSheet = wpsApp.Worksheets.Add() as any;
                    pivotSheet.Name = target_sheet;
                }
            } else {
                // 检查工作表名称
                try {
                    pivotSheet = wpsApp.Worksheets.Item(pivotTableName);
                    // 如果存在同名工作表，则添加数字后缀
                    let i = 0;
                    while (pivotSheet) {
                        pivotTableName = `${pivot_table_name}_${++i}`;
                        try {
                            pivotSheet = wpsApp.Worksheets.Item(pivotTableName);
                        } catch {
                            break;
                        }
                    }
                } catch {
                    // 工作表不存在，可以创建
                }

                // 创建新工作表
                pivotSheet = wpsApp.Worksheets.Add() as any;
                pivotSheet.Name = pivotTableName;
            }
            // 创建透视表缓存
            const pivotCache = wpsApp.ActiveWorkbook.PivotCaches().Create(
                1, // xlDatabase
                dataRange
            );
            console.log("pivotCache", pivotCache);

            // 使用目标地址创建透视表
            const targetRange = pivotSheet.Range(target_address);
            // 创建透视表
            pivotTable = pivotCache.CreatePivotTable(
                targetRange,
                pivotTableName
            );
        }

        // 3. 清除现有的字段设置（如果是重新配置现有透视表）
        if (isPivotTable) {
            // WPS中清除透视表现有的字段
            for (let i = pivotTable.RowFields.Count; i >= 1; i--) {
                pivotTable.RowFields(i).Orientation = 0; // xlHidden
            }

            for (let i = pivotTable.ColumnFields.Count; i >= 1; i--) {
                pivotTable.ColumnFields(i).Orientation = 0; // xlHidden
            }

            for (let i = pivotTable.DataFields.Count; i >= 1; i--) {
                pivotTable.DataFields(i).Orientation = 0; // xlHidden
            }

            for (let i = pivotTable.PageFields.Count; i >= 1; i--) {
                pivotTable.PageFields(i).Orientation = 0; // xlHidden
            }
        }

        // 获取表头数据
        const headers = [];
        for (let i = 1; i <= columnCount; i++) {
            headers.push(dataRange.Cells.Item(1, i).Value2);
        }

        // 4. 添加字段
        // 添加行字段
        for (const rowIndex of rows) {
            const fieldName = headers[rowIndex - 1];
            const pivotField = pivotTable.PivotFields(fieldName);
            pivotField.Orientation = 1; // xlRowField
        }

        // 添加列字段
        for (const colIndex of columns) {
            const fieldName = headers[colIndex - 1];
            const pivotField = pivotTable.PivotFields(fieldName);
            pivotField.Orientation = 2; // xlColumnField
        }

        // 添加数据字段
        for (const valueItem of values) {
            const fieldName = headers[valueItem.column - 1];
            const pivotField = pivotTable.PivotFields(fieldName);
            pivotField.Orientation = 4; // xlDataField

            // 设置汇总方式
            const summarize_by = valueItem.summarize_by.toLowerCase();
            let functionType = -4157; // xlSum (默认)

            if (summarize_by === "count") {
                functionType = -4112; // xlCount
            } else if (summarize_by === "average") {
                functionType = -4106; // xlAverage
            } else if (summarize_by === "min") {
                functionType = -4139; // xlMin
            } else if (summarize_by === "max") {
                functionType = -4136; // xlMax
            } else if (summarize_by === "product") {
                functionType = -4149; // xlProduct
            } else if (summarize_by === "countNumbers") {
                functionType = -4113; // xlCountNums
            } else if (summarize_by === "stdDev") {
                functionType = -4155; // xlStDev
            } else if (summarize_by === "stdDevP") {
                functionType = -4156; // xlStDevP
            } else if (summarize_by === "var") {
                functionType = -4166; // xlVar
            } else if (summarize_by === "varP") {
                functionType = -4167; // xlVarP
            }

            pivotField.Function = functionType;
            // 🆕 设置自定义显示名称
            // if (valueItem.title) {
            //     // 获取刚添加的数据字段（最后一个）
            //     const dataField = pivotTable.DataFields(pivotTable.DataFields.Count);
            //     dataField.Caption = valueItem.title;  // 设置显示名称
            // }
        }

        // 添加筛选字段
        for (const filterIndex of filters) {
            const fieldName = headers[filterIndex - 1];
            const pivotField = pivotTable.PivotFields(fieldName);
            pivotField.Orientation = 3; // xlPageField
        }

        // 刷新透视表
        pivotTable.Update();

        // 激活工作表
        pivotSheet.Activate();

        // 获取透视表值区域
        const dataRange2 = pivotTable.DataBodyRange;
        console.log("dataRange2", dataRange2);
        const values2 = [];

        if (dataRange2) {
            for (let r = 1; r <= dataRange2.Rows.Count; r++) {
                const row = [];
                for (let c = 1; c <= dataRange2.Columns.Count; c++) {
                    row.push(dataRange2.Cells.Item(r, c).Value2);
                }
                values2.push(row);
            }
        }

        // 获取透视表所在位置的完整地址
        const pivotTableRange = pivotTable.TableRange2;
        const pivotAddress = pivotTableRange ? pivotTableRange.Address() : target_address;

        return {
            pivotSheetName: pivotSheet.Name,
            pivotTableName: pivotTable.Name,
            values: values2,
            address: `${pivotSheet.Name}!${pivotAddress}`
        };

    } catch (error) {
        console.error("创建透视表工作表时出错:", error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error("创建透视表时出错:" + errorMessage);
    }
}

// ArrayBuffer转Base64的辅助函数
function arrayBufferToBase64(buffer: ArrayBuffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

// 创建透视表图表
export async function createPivotChart2({
    pivotSheetName = '',
    pivotTableName = '',
    chartType,
    chartTitle,
}: {
    pivotSheetName?: string;
    pivotTableName?: string;
    chartType?: string;
    chartTitle?: string;
}) {
    try {
        const wpsApp = wps.EtApplication();
        const pivotSheet = wpsApp.Worksheets.Item(pivotSheetName);

        // 等待透视表数据完全加载
        await new Promise(resolve => setTimeout(resolve, 1000));

        // 查找透视表
        let pivotTable = null;
        for (let i = 1; i <= pivotSheet.PivotTables().Count; i++) {
            if (pivotSheet.PivotTables(i).Name === pivotTableName) {
                pivotTable = pivotSheet.PivotTables(i);
                break;
            }
        }

        if (!pivotTable) {
            throw new Error(`未找到透视表 ${pivotTableName}`);
        }

        // 获取透视表范围
        const pivotRange = pivotTable.TableRange2;
        console.log("pivotRange", pivotRange);
        const chartLeft = pivotRange.Left + pivotRange.Width + 10;

        // 映射图表类型
        const wpsChartType = chartMap[chartType as keyof typeof chartMap];
        if (!wpsChartType) {
            console.warn(`不支持的图表类型: ${chartType}`);
            return null;
        }

        // 创建图表
        const chart = pivotSheet.ChartObjects().Add(
            chartLeft,
            50,
            360,
            240
        ).Chart;
        console.log("chart", wpsChartType);
        // 设置图表类型和数据源
        chart.ChartType = wpsChartType;
        chart.SetSourceData(pivotRange);
        chart.HasTitle = true;
        chart.ChartTitle.Text = chartTitle;

        // 导出图表为图片
        // WPS可能不支持直接获取Base64编码的图片，这里提供替代方案
        // 1. 导出到临时文件
        let tempDir;

        try {
            // 尝试使用活动工作簿的路径
            tempDir = wpsApp.ActiveWorkbook.Path;
            if (!tempDir) {
                tempDir = await wps.FileSystem.tmpdir();
            }
        } catch (e) {
            tempDir = await wps.FileSystem.tmpdir();
        }
        const tempPath = tempDir + "/pivot_chart_" + Date.now() + ".png";
        console.log("tempPath", tempPath);
        chart.Export(tempPath, 'PNG');

        const binaryData = wps.FileSystem.readAsBinaryString(tempPath);
        console.log("binaryData", binaryData);

        // 将二进制字符串转换为 Uint8Array
        const bytes = new Uint8Array(binaryData.length);
        for (let i = 0; i < binaryData.length; i++) {
            bytes[i] = binaryData.charCodeAt(i);
        }

        // 转换为 Base64
        let binary = '';
        bytes.forEach(byte => binary += String.fromCharCode(byte));
        const base64Data = btoa(binary);

        const base64Image = "data:image/png;base64," + base64Data;
        console.log("base64Image", base64Image);

        // 激活工作表
        pivotSheet.Activate();

        return {
            image: base64Image,
            title: chartTitle,
        };

    } catch (error) {
        console.error("创建透视表图表时出错:", error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error("创建图表时出错:" + errorMessage);
    }
}


export async function AddChart({
    address = '',
    type = '',
    title = '',
    xAxisTitle = '',
    yAxisTitle = '',
    yAxisTitles = [],
    isStack = false,
    position = []
}) {
    try {
        const wpsApp = wps.EtApplication();

        // 解析地址
        let sheet: Et.Worksheet;
        if (address.indexOf('!') > 0) {
            const sheetName = address.split('!')[0];
            sheet = wpsApp.Worksheets.Item(sheetName);
        } else {
            sheet = wpsApp.ActiveSheet;
        }

        let rangeAddress = address.indexOf('!') > 0 ? address.split('!')[1] : address;
        const dataRange = sheet.Range(rangeAddress);

        // 映射图表类型
        const wpsChartType = chartMap[type as keyof typeof chartMap];
        if (!wpsChartType) {
            console.warn(`不支持的图表类型: ${type}`);
            return null;
        }

        // 添加图表
        const chartObj = sheet.ChartObjects().Add(
            dataRange.Left + dataRange.Width + pixelsToPoints(position?.[0] || 50),
            pixelsToPoints(position?.[1] || 50),
            pixelsToPoints(360),
            pixelsToPoints(240)
        ) as Et.ChartObject;

        const chart = chartObj.Chart;
        chart.ChartType = wpsChartType; // 直接使用WpsEnum中的枚举值
        chart.SetSourceData(dataRange);

        // 设置标题
        if (title) {
            chart.HasTitle = true;
            chart.ChartTitle.Text = title;
        }

        // 设置X轴标题
        if (xAxisTitle) {
            const chartAxes = chart.Axes(WpsEnum.xlCategory);
            if (chartAxes) {
                chartAxes.HasTitle = true;
                chartAxes.AxisTitle.Text = xAxisTitle;
            }
            // chart.Axes(WpsEnum.xlCategory).HasTitle = true; // 1 = xlCategory (X轴)
            // chart.Axes(WpsEnum.xlCategory).AxisTitle.Text = xAxisTitle;
        }

        // 设置Y轴标题
        if (yAxisTitle) {
            const chartAxes = chart.Axes(WpsEnum.xlValue);
            if (chartAxes) {
                chartAxes.HasTitle = true;
                chartAxes.AxisTitle.Text = yAxisTitle;
            }
            // chart.Axes(WpsEnum.xlValue).HasTitle = true; // 2 = xlValue (Y轴)
            // chart.Axes(WpsEnum.xlValue).AxisTitle.Text = yAxisTitle;
        }

        // 设置堆积图表模式
        if (isStack && (type === "Column" || type === "Bar" || type === "Area")) {
            // 设置为堆积模式
            chart.ChartType = type === "Column" ? WpsEnum.xlColumnStacked :
                type === "Bar" ? WpsEnum.xlBarStacked : WpsEnum.xlAreaStacked;
        }

        // 1. 导出到临时文件
        let tempDir;

        try {
            // 尝试使用活动工作簿的路径
            tempDir = wpsApp.ActiveWorkbook.Path;
            if (!tempDir) {
                tempDir = await wps.FileSystem.tmpdir();
            }
        } catch (e) {
            tempDir = await wps.FileSystem.tmpdir();
        }
        const tempPath = tempDir + "/pivot_chart_" + Date.now() + ".png";
        console.log("tempPath", tempPath);
        chart.Export(tempPath, 'PNG');

        const binaryData = wps.FileSystem.readAsBinaryString(tempPath);
        console.log("binaryData", binaryData);

        // 将二进制字符串转换为 Uint8Array
        const bytes = new Uint8Array(binaryData.length);
        for (let i = 0; i < binaryData.length; i++) {
            bytes[i] = binaryData.charCodeAt(i);
        }

        // 转换为 Base64
        let binary = '';
        bytes.forEach(byte => binary += String.fromCharCode(byte));
        const base64Data = btoa(binary);

        const base64Image = "data:image/png;base64," + base64Data;
        console.log("base64Image", base64Image);

        return base64Image;

    } catch (error) {
        console.error("创建普通图表时出错:", error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error("创建图表时出错:" + errorMessage);
    }
}

async function getPivotTableData({
    pivotSheetName = '',
    pivotTableName = '',
}: {
    pivotSheetName?: string,
    pivotTableName?: string,
}): Promise<{
    values: string[][],
    address: string
}> {
    try {
        const wpsApp = wps.EtApplication();

        if (!pivotSheetName || !pivotTableName) {
            throw new Error("透视表所在工作表名称和透视表名称必须指定");
        }

        // 获取透视表所在的工作表
        let pivotSheet: any;
        try {
            pivotSheet = wpsApp.Worksheets.Item(pivotSheetName);
        } catch (e) {
            throw new Error(`未找到工作表 ${pivotSheetName}`);
        }

        // 查找指定的透视表
        let pivotTable = null;
        for (let i = 1; i <= pivotSheet.PivotTables().Count; i++) {
            if (pivotSheet.PivotTables(i).Name === pivotTableName) {
                pivotTable = pivotSheet.PivotTables(i);
                break;
            }
        }

        if (!pivotTable) {
            throw new Error(`在工作表 ${pivotSheetName} 中未找到透视表 ${pivotTableName}`);
        }

        // 获取透视表数据区域（DataBodyRange）
        const dataBodyRange = pivotTable.DataBodyRange;
        const values = [];

        if (dataBodyRange) {
            const rowCount = dataBodyRange.Rows.Count;
            const columnCount = dataBodyRange.Columns.Count;

            // 遍历获取所有单元格的值
            for (let r = 1; r <= rowCount; r++) {
                const row = [];
                for (let c = 1; c <= columnCount; c++) {
                    const cell = dataBodyRange.Cells.Item(r, c);
                    row.push(cell.Value2 !== undefined ? cell.Value2 : "");
                }
                values.push(row);
            }
        }

        // 获取透视表所在位置的完整地址（TableRange2包含整个透视表，包括字段标签和数据）
        const pivotTableRange = pivotTable.TableRange2;
        const pivotAddress = pivotTableRange ? pivotTableRange.Address() : '';

        return {
            values: values,
            address: `${pivotSheetName}!${pivotAddress}`
        };

    } catch (error) {
        console.error("获取透视表数据时出错:", error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error("获取透视表数据失败:" + errorMessage);
    }
}

// 创建透视表主函数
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
    try {
        // 创建透视表工作表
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
        console.log("透视表创建结果:", result);
        if (!result)
            return null;

        const data = await getPivotTableData({
            pivotSheetName: result.pivotSheetName,
            pivotTableName: result.pivotTableName,
        });

        return {
            pivotTableName: result.pivotTableName,
            values: data.values,
            address: data.address
        };


    } catch (error) {
        console.error("创建透视表主函数出错:", error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error("创建透视表失败:" + errorMessage);
    }
}

export async function getPivotTables({
    sheetName = ''
}: {
    sheetName?: string
}): Promise<{ pivotTableName: string, values?: string[][], address?: string }[]> {
    try {
        const wpsApp = wps.EtApplication();

        // Get the sheet
        let sheet: Et.EtWorksheet;
        if (sheetName) {
            try {
                sheet = wpsApp.Worksheets.Item(sheetName);
            } catch (e) {
                throw new Error(`未找到工作表 ${sheetName}`);
            }
        } else {
            sheet = wpsApp.ActiveSheet;
        }

        // Get all pivot tables in the sheet
        const pivotTables = sheet.PivotTables() as any;
        const result = [];
        console.log(pivotTables);
        // Iterate through each pivot table
        for (let i = 1; i <= pivotTables.Count; i++) {
            const pivotTable = sheet.PivotTables(i);

            // Get the pivot table range (TableRange2 includes the entire pivot table)
            const pivotTableRange = pivotTable.TableRange2;
            const pivotAddress = pivotTableRange ? pivotTableRange.Address() : '';

            // Optionally get the data values
            const dataBodyRange = pivotTable.DataBodyRange;
            const values = [];

            if (dataBodyRange) {
                const rowCount = dataBodyRange.Rows.Count;
                const columnCount = dataBodyRange.Columns.Count;

                // Iterate through all cells in the data body range
                for (let r = 1; r <= rowCount; r++) {
                    const row = [];
                    for (let c = 1; c <= columnCount; c++) {
                        const cell = dataBodyRange.Cells.Item(r, c);
                        row.push(cell.Value2 !== undefined ? cell.Value2 : "");
                    }
                    values.push(row);
                }
            }

            // Add pivot table info to result
            result.push({
                pivotTableName: pivotTable.Name,
                address: pivotAddress ? `${sheet.Name}!${pivotAddress}` : undefined,
                values: values.length > 0 ? values : undefined
            });
        }

        return result;

    } catch (error) {
        console.error("获取透视表时出错:", error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error("获取透视表失败:" + errorMessage);
    }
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
    try {
        const wpsApp = wps.EtApplication();

        if (!pivot_sheet_name || !pivot_table_name) {
            throw new Error("透视表所在工作表名称和透视表名称必须指定");
        }

        // 获取透视表所在的工作表
        let pivotSheet: any;
        try {
            pivotSheet = wpsApp.Worksheets.Item(pivot_sheet_name);
        } catch (e) {
            throw new Error(`未找到工作表 ${pivot_sheet_name}`);
        }

        // 查找指定的透视表
        let pivotTable = null;
        for (let i = 1; i <= pivotSheet.PivotTables().Count; i++) {
            if (pivotSheet.PivotTables(i).Name === pivot_table_name) {
                pivotTable = pivotSheet.PivotTables(i);
                break;
            }
        }

        if (!pivotTable) {
            throw new Error(`在工作表 ${pivot_sheet_name} 中未找到透视表 ${pivot_table_name}`);
        }

        // 获取透视表范围
        const pivotRange = pivotTable.TableRange2;
        if (!pivotRange) {
            throw new Error("无法获取透视表范围");
        }

        // 确定目标工作表
        let targetSheet: any;
        const targetSheetName = target_sheet || pivot_sheet_name;

        try {
            targetSheet = wpsApp.Worksheets.Item(targetSheetName);
        } catch (e) {
            // 如果目标工作表不存在，创建新工作表
            targetSheet = wpsApp.Worksheets.Add();
            targetSheet.Name = targetSheetName;
        }

        // 确定图表位置
        let chartLeft = 0;
        let chartTop = 0;

        if (target_address) {
            // 如果指定了目标地址，使用该地址的位置
            const targetRange = targetSheet.Range(target_address);
            chartLeft = targetRange.Left;
            chartTop = targetRange.Top + targetRange.Height;
        } else {
            // 否则，将图表放在透视表的右侧或下方
            chartLeft = pivotRange.Left + pivotRange.Width + 10;
            chartTop = pivotRange.Top;
        }

        // 映射图表类型
        const wpsChartType = chartMap[chart_type as keyof typeof chartMap];
        if (!wpsChartType) {
            console.warn(`不支持的图表类型: ${chart_type}`);
            return null;
        }

        // 创建图表对象
        const chartObj = targetSheet.ChartObjects().Add(
            chartLeft,
            chartTop,
            pixelsToPoints(width || 360),
            pixelsToPoints(height || 240)
        ) as Et.ChartObject;

        const chart = chartObj.Chart;

        // 设置图表类型和数据源
        chart.ChartType = wpsChartType;
        chart.SetSourceData(pivotRange);

        // 设置图表标题
        if (chart_name) {
            chart.HasTitle = true;
            chart.ChartTitle.Text = chart_name;
        }

        // 导出图表为临时文件
        let tempDir;
        try {
            tempDir = wpsApp.ActiveWorkbook.Path;
            if (!tempDir) {
                tempDir = await wps.FileSystem.tmpdir();
            }
        } catch (e) {
            tempDir = await wps.FileSystem.tmpdir();
        }

        const tempPath = tempDir + "/pivot_chart_" + Date.now() + ".png";
        console.log("临时文件路径:", tempPath);

        // 导出图表
        chart.Export(tempPath, 'PNG');

        // 读取导出的图片文件
        const binaryData = wps.FileSystem.readAsBinaryString(tempPath);

        // 将二进制字符串转换为 Base64
        const bytes = new Uint8Array(binaryData.length);
        for (let i = 0; i < binaryData.length; i++) {
            bytes[i] = binaryData.charCodeAt(i);
        }

        let binary = '';
        bytes.forEach(byte => binary += String.fromCharCode(byte));
        const base64Data = btoa(binary);

        const base64Image = "data:image/png;base64," + base64Data;
        console.log("图表Base64数据已生成");

        // 激活目标工作表
        targetSheet.Activate();

        return {
            image: base64Image,
            title: chart_name,
        };

    } catch (error) {
        console.error("创建透视表图表时出错:", error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error("创建图表时出错:" + errorMessage);
    }
}


/**
 * 创建透视表切片器
 * @param {Object} param - 切片器参数
 * @param {string} param.pivotTableName - 透视表名称
 * @param {string} param.pivotSheetName - 透视表所在工作表名称
 * @param {string} param.fieldName - 字段名称
 * @param {string} [param.slicerName] - 切片器名称（可选）
 * @param {Object} [param.position] - 位置信息（可选）
 * @param {number} [param.position.left] - 左边距（磅值）
 * @param {number} [param.position.top] - 上边距（磅值）
 * @returns {Promise<Object>} - 返回切片器名称和位置信息
 */
export async function createSlicer({
    pivotTableName,
    pivotSheetName,
    fieldName,
    slicerName,
    position,
    targetSheetName
}: {
    pivotTableName: string;
    pivotSheetName: string;
    fieldName: string;
    slicerName?: string;
    position?: {
        left?: number;
        top?: number;
    };
    targetSheetName?: string;
}): Promise<{ slicerName: string; position?: { left: number; top: number } }> {
    try {
        const wpsApp = wps.EtApplication();
        const workbook = wpsApp.ActiveWorkbook;

        if (!workbook) {
            throw new Error("没有打开的工作簿");
        }

        // 获取透视表所在的工作表
        let pivotSheet: any;
        try {
            pivotSheet = workbook.Worksheets.Item(pivotSheetName);
        } catch (e) {
            throw new Error(`未找到工作表 ${pivotSheetName}`);
        }

        // 查找指定的透视表
        let pivotTable = null;
        for (let i = 1; i <= pivotSheet.PivotTables().Count; i++) {
            if (pivotSheet.PivotTables(i).Name === pivotTableName) {
                pivotTable = pivotSheet.PivotTables(i);
                break;
            }
        }

        if (!pivotTable) {
            throw new Error(`在工作表 ${pivotSheetName} 中未找到透视表 ${pivotTableName}`);
        }

        // 获取指定的字段
        let pivotField = null;
        try {
            pivotField = pivotTable.PivotFields(fieldName);
        } catch (e) {
            throw new Error(`在透视表中未找到字段 ${fieldName}`);
        }

        // 确定目标工作表
        let targetSheet = wpsApp.ActiveSheet;
        if (targetSheetName) {
            try {
                targetSheet = workbook.Worksheets.Item(targetSheetName);
            } catch (e) {
                // 如果目标工作表不存在，创建新工作表
                targetSheet = workbook.Worksheets.Add();
                targetSheet.Name = targetSheetName;
            }
        }

        // 如果没有提供切片器名称，生成一个默认名称
        const finalSlicerName = slicerName || `Slicer_${fieldName}_${Date.now()}`;

        // 添加切片器缓存并创建切片器
        // 使用 WPS API: ActiveWorkbook.SlicerCaches.Add2(pivotTable, pivotField, name, xlSlicer)
        // xlSlicer 的值通常是 1
        const slicerCache = workbook.SlicerCaches.Add2(
            pivotTable,
            pivotField,
            `Cache_${finalSlicerName}`,
            1
        );

        // 确定切片器位置
        const left = position?.left ?? 252;
        const top = position?.top ?? 522;

        // 在目标工作表上添加切片器
        const slicerCacheTyped = slicerCache as any;
        const slicer = slicerCacheTyped.Slicers.Add(
            targetSheet,
            null,
            finalSlicerName,
            finalSlicerName,
            left,
            top,
            144,
            216
        );

        // 激活目标工作表
        targetSheet.Activate();

        return {
            slicerName: finalSlicerName,
            position: {
                left: left,
                top: top
            }
        };

    } catch (error) {
        console.error("创建切片器时出错:", error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error("创建切片器失败:" + errorMessage);
    }
}

export const openDialog = async (fullUrl: string, options: any = {}, callback?: (result: any) => void): Promise<void> => {
    return Promise.resolve();
}
