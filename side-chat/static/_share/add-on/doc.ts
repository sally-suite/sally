import { ITableOption } from "chat-list/types/api/sheet";

const doc = {
    selectedText: ''
}

export const insertText = async (text: string) => { }

export const insertImage = async (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) => { }

export const insertTable = async (values: string[][], options: ITableOption) => { }

export const getSelectedText = async (): Promise<string> => {
    return doc.selectedText
}

export const getDocumentContent = async () => {
    return '';
}

export const registSelectEvent = async (callback: (text: string | { src: string, alt: string }, type: 'text' | 'image') => void) => {
    // side_panel.js

    chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
        console.log(message)
        if (message.type === 'text' && message.selectedText) {

            // 在 side panel 中展示选取的内容
            // document.getElementById('selectedContent').textContent = message.selectedText;
            if (callback) {
                doc.selectedText = message.selectedText
                callback(message.selectedText, 'text')
            }
        } else if (message.type === 'image' && message.src) {
            if (callback) {
                callback({ src: message.src, alt: message.alt }, 'image')
            }
        }
    });

}

export const getSelectedImageInfo = (): Promise<{ title: string, description: string }> => {

}


export function runScript(code: string) {
    // eval(`(${code})()`);
}
