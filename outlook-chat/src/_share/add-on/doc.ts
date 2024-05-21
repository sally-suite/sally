import { ITableOption } from "chat-list/types/api/sheet";

export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph'
    position?: Word.InsertLocation
} = {
        type: 'html',
        position: Word.InsertLocation.after
    }): Promise<void> => {
    const { type = 'html' } = options;

    return new Promise((resolve, reject) => {
        Office.context.document.setSelectedDataAsync(
            text,
            {
                coercionType: type == 'html' ? Office.CoercionType.Html : Office.CoercionType.Text
            },
            (asyncResult) => {
                if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                    resolve(null);
                } else {
                    reject(asyncResult.error);
                }
            }
        );
    })
}

export const insertImage = async (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) => {
    return new Promise((resolve, reject) => {

    })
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
    return new Promise((resolve, reject) => {

    })

}

export const getSelectedText = async (): Promise<string> => {
    return new Promise((resolve, reject) => {
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Text,
            (asyncResult) => {
                if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                    resolve(asyncResult.value as string);
                } else {
                    reject(asyncResult.error);
                }
            }
        );
    })
}

export const getDocumentContent = async () => {
    return "";
}

export const registSelectEvent = async (callback: (text: string) => void) => {
    Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, function (eventArgs) {
        // 处理文档选择文本事件
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, function (result: any) {
            if (result.status === Office.AsyncResultStatus.Succeeded) {
                // console.log("Selected text: " + result.value);
                callback(result.value);
            } else {
                console.error("Error getting selected text: " + result.error.message);
            }
        });
    });
}

export const getSelectedImageInfo = (): Promise<{ title: string, description: string }> => {
    return null;
}


export function runScript(code: string) {
    eval(`(${code})()`);
}
