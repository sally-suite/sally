import { ITableOption } from "chat-list/types/api/sheet";

export const insertText = async (text: string) => {

}

export const insertImage = async (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) => {

}

export const insertTable = async (values: string[][], options: ITableOption) => {


}

export const getSelectedText = async (): Promise<string> => {
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) {
        const selectedText = selection.toString();
        return selectedText;
    } else {
        return 'No text selected';
    }
}

export const getDocumentContent = async () => {
    // 先检查Article 标签
    const article = document.querySelector('article')
    if (article) {
        return article.innerText
    }
    // 再检查 main 标签
    const main = document.querySelector('main')
    if (main) {
        return main.innerText
    }
    return document.body.innerText
}

export const registSelectEvent = async (callback: (text: string) => void) => {

}

export const getSelectedImageInfo = (): Promise<{ title: string, description: string }> => {

}


export function runScript(code: string) {
    // eval(`(${code})()`);
}
