import { ITableOption } from "chat-list/types/api/sheet";
import { Footnote } from "chat-list/types/api/doc";
import { runCode } from "./code";
import { buildHtml } from "chat-list/utils";

const oneNote = {
    selectedText: ''
}

export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph' | 'markdown'
    position?: 'after' | 'before' | 'replace'
} = {
        type: 'text',
        position: 'after'
    }): Promise<void> => {
    const { type = 'html', } = options;
    console.log(text);

    if (type === 'html') {
        return new Promise((resolve, reject) => {
            Office.context.document.setSelectedDataAsync(
                text,
                {
                    coercionType: type === 'html' ? Office.CoercionType.Html : Office.CoercionType.Text,

                },
                (asyncResult) => {
                    if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                        resolve(null);
                    } else {
                        reject(asyncResult.error);
                    }
                }
            );
        });
    } else {
        // For OneNote, we'll need to adapt the markdown insertion
        await insertMarkdownToOneNote(text);
    }
}

// Helper function to insert markdown into OneNote
const insertMarkdownToOneNote = async (markdown: string): Promise<void> => {
    return new Promise(async (resolve, reject) => {
        const html = await buildHtml(markdown, true);
        const h = html.replace(/<mjx-container/g, '<p').replace(/<\/mjx-container>/g, '</p>');
        Office.context.document.setSelectedDataAsync(
            h,
            { coercionType: Office.CoercionType.Html },
            (asyncResult) => {
                if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                    resolve();
                } else {
                    reject(asyncResult.error);
                }
            }
        );
    });
}

export const insertFootnote = async (footnote: Footnote): Promise<void> => {
    return Promise.resolve();
}

export const insertImage = async (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string): Promise<void> => {
    if (!base64) return Promise.resolve();
    const img = base64.split(',')[1];
    const imgHtml = `<img src="data:image/png;base64,${img}" ${width ? `width="${width}"` : ''} ${height ? `height="${height}"` : ''} ${altTitle ? `alt="${altTitle}"` : ''} />`;

    return new Promise<void>((resolve, reject) => {
        Office.context.document.setSelectedDataAsync(
            imgHtml,
            { coercionType: Office.CoercionType.Html },
            (result) => {
                if (result.status === Office.AsyncResultStatus.Succeeded) {
                    resolve();
                } else {
                    reject(result.error);
                }
            }
        );
    });
}

export const insertTable = async (values: string[][], options: ITableOption): Promise<void> => {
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

    // Build HTML for the table
    let tableHtml = '<table style="border-collapse: collapse; width: 100%;">';

    for (let i = 0; i < values.length; i++) {
        tableHtml += '<tr>';
        const bgColor = i === 0 ? headerRowColor :
            i % 2 === 0 ? secondRowColor : firstRowColor;
        const fontColor = i === 0 ? headerFontColor : rowFontColor;
        const fontWeight = i === 0 ? 'bold' : 'normal';

        for (let j = 0; j < values[i].length; j++) {
            tableHtml += `<td style="border: 1px solid ${borderColor}; padding: 5px; background-color: ${bgColor}; color: ${fontColor}; font-weight: ${fontWeight};">${values[i][j]}</td>`;
        }

        tableHtml += '</tr>';
    }

    tableHtml += '</table>';

    return new Promise<void>((resolve, reject) => {
        Office.context.document.setSelectedDataAsync(
            tableHtml,
            { coercionType: Office.CoercionType.Html },
            (result) => {
                if (result.status === Office.AsyncResultStatus.Succeeded) {
                    resolve();
                } else {
                    reject(result.error);
                }
            }
        );
    });
}

export const getSelectedText = async (): Promise<string> => {
    if (oneNote.selectedText) {
        return oneNote.selectedText;
    }

    return new Promise((resolve, reject) => {
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, (result: any) => {
            if (result.status === Office.AsyncResultStatus.Succeeded) {
                resolve(result.value);
            } else {
                resolve("");
            }
        });
    });
}

export const getDocumentContent = async () => {
    return OneNote.run(async (context) => {
        const page = context.application.getActivePage();
        // 加载页面内容
        page.load('contents');
        await context.sync();
        console.log('1')

        // 加载所有内容项的outline属性
        for (let i = 0; i < page.contents.items.length; i++) {
            const content = page.contents.items[i];
            content.load('outline');
        }
        await context.sync();
        console.log('2')

        // 加载所有段落集合
        for (let i = 0; i < page.contents.items.length; i++) {
            const content = page.contents.items[i];
            content.outline.paragraphs.load('items');
        }
        await context.sync();
        console.log('3')

        // 为每个段落加载type属性，以便检查段落类型
        for (let i = 0; i < page.contents.items.length; i++) {
            const content = page.contents.items[i];
            for (let j = 0; j < content.outline.paragraphs.items.length; j++) {
                const paragraph = content.outline.paragraphs.items[j];
                paragraph.load('type');
            }
        }
        await context.sync();

        // 只为文本类型的段落加载richText
        for (let i = 0; i < page.contents.items.length; i++) {
            const content = page.contents.items[i];
            for (let j = 0; j < content.outline.paragraphs.items.length; j++) {
                const paragraph = content.outline.paragraphs.items[j];
                // 检查段落类型是否为RichText
                if (paragraph.type === 'RichText') {
                    paragraph.load('richText');
                }
            }
        }
        await context.sync();
        console.log('4')

        // 提取所有文本内容
        let fullText = '';
        for (let i = 0; i < page.contents.items.length; i++) {
            const content = page.contents.items[i];
            for (let j = 0; j < content.outline.paragraphs.items.length; j++) {
                const paragraph = content.outline.paragraphs.items[j];
                // 安全获取文本内容
                if (paragraph.type === 'RichText' && paragraph.richText) {
                    fullText += paragraph.richText.text + ' ';
                }
            }
        }

        return fullText;
    });
}
export const registSelectEvent = (callback: (text: string) => void) => {
    const handler = () => {
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, function (result: any) {
            if (result.status === Office.AsyncResultStatus.Succeeded) {
                oneNote.selectedText = result.value;
                callback(result.value);
            } else {
                console.error("Error getting selected text: " + result.error.message);
            }
        });
    }

    Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, handler);

    return () => {
        Office.context.document.removeHandlerAsync(Office.EventType.DocumentSelectionChanged, {
            handler
        });
    }
}

export const getSelectedImageInfo = (): Promise<{ title: string, description: string }> => {
    // OneNote might have different capabilities for image metadata
    // This is a simplified implementation
    return new Promise((resolve) => {
        resolve({
            title: '',
            description: ''
        });
    });
}

export function deselect() {
    oneNote.selectedText = '';
}

export const runScript = runCode;

export async function insertTitle(titleText: string, headingLevel: number) {

}

export async function insertParagraph(paragraphText: string | string[]) {

}

export function removeLineBreaks(): Promise<any> {
    return Promise.resolve();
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
