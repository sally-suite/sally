import { ITableOption } from "chat-list/types/api/sheet";

export const insertText = async (text: string): Promise<void> => {
    window.Asc.plugin.executeMethod("PasteHtml", [text]);
    // PasteHtml(htmlText)
}
export const insertImage = async (base64: string, width: number, height: number): Promise<void> => {
    window.Asc.plugin.executeMethod("InsertOleObject", [
        {
            "Data": "image",
            "ImageData": base64,
            "ApplicationId": "asc.{2EAF5639-897A-499F-9E18-BC7849C8005D}",
            "Width": width / 2,
            "Height": height / 2,
            "WidthPix": width,
            "HeightPix": height
        },
        true]);
}

export const insertTable = async (values: string[][], options: ITableOption) => {
    const {
        headerRowColor = '#80cf9c',
        headerFontColor = '#000000',
        firstRowColor = '#ffffff',
        secondRowColor = '#eaf8f0',
        footerRowColor = '#bbe7cc',
        borderColor = '#EDEDED',
        rowFontColor = '#000000',
        theme = 'LIGHT_GREY',
    } = options;
    const context = await Word.run(async (context) => context);
    // 获取当前文档的内容
    var body = context.document.body;

    // 插入一个新的表格
    var table = body.insertTable(values.length, values[0].length, "End", values);
    // table.styleBuiltIn = Word.BuiltInStyleName.gridTable5Dark_Accent2;
    // table.styleFirstColumn = false;
    // table.style.
    table.getBorder(Word.BorderLocation.all).color = borderColor;
    // table.rows.load(['items'])
    // await context.sync();
    // table.rows.items[0].font.color = headerFontColor;
    // table.rows.items[0].shadingColor = headerRowColor;
    // // 遍历二维数组并将数据填充到表格中
    // for (var i = 1; i < values.length; i++) {
    //     let row = table.rows.items[i];
    //     row.font.color = rowFontColor;
    //     if (i % 2 == 0) {
    //         row.shadingColor = secondRowColor;
    //     } else {
    //         row.shadingColor = firstRowColor;
    //     }
    // }
    for (let i = 0; i < values.length; i++) {
        if (i == 0) {
            for (let j = 0; j < values[i].length; j++) {
                let cell = table.getCell(i, j);
                cell.parentRow.font.color = headerFontColor;
                cell.parentRow.font.bold = true;
                cell.shadingColor = headerRowColor;
                cell.parentRow.setCellPadding(Word.CellPaddingLocation.top, 5);
                cell.parentRow.setCellPadding(Word.CellPaddingLocation.bottom, 5);
                cell.parentRow.setCellPadding(Word.CellPaddingLocation.left, 5);
                cell.parentRow.setCellPadding(Word.CellPaddingLocation.right, 5);
            }
            continue
        }
        for (let j = 0; j < values[i].length; j++) {
            let cell = table.getCell(i, j);
            cell.parentRow.font.color = rowFontColor;
            cell.parentRow.font.bold = false;
            cell.parentRow.setCellPadding(Word.CellPaddingLocation.top, 5);
            cell.parentRow.setCellPadding(Word.CellPaddingLocation.bottom, 5);
            cell.parentRow.setCellPadding(Word.CellPaddingLocation.left, 5);
            cell.parentRow.setCellPadding(Word.CellPaddingLocation.right, 5);
            if (i % 2 == 0) {
                cell.shadingColor = secondRowColor;
            } else {
                cell.shadingColor = firstRowColor;
            }
        }
    }
    // 执行 Word 操作
    return context.sync();

}

export const getSelectedText = async (): Promise<string> => {
    return new Promise((resolve, reject) => {
        window.Asc.plugin.executeMethod('GetSelectedText', null, function (text: string) {
            resolve(text);
        });
    });

}

export const registSelectEvent = async (callback: (text: string) => void) => {
    Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, function (eventArgs) {
        // 处理文档选择文本事件
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, function (result: any) {
            debugger;
            if (result.status === Office.AsyncResultStatus.Succeeded) {
                console.log("Selected text: " + result.value);
                callback(result.value);
            } else {
                console.error("Error getting selected text: " + result.error.message);
            }
        });
    });
}


export function runScript(code: string) {
    eval(`(${code})()`);
}
