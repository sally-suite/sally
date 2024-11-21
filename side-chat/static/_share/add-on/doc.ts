import { ITableOption } from "chat-list/types/api/sheet";
import { base64ToFile } from "chat-list/utils";

const doc = {
    selectedText: ''
}

export const insertText = async (text: string, option: any = {}) => {
    const { type = 'html' } = option;
    const tab = await getCurrentTab();
    const message = {
        action: 'insertText',
        content: text,
        type
    };

    return new Promise((resolve, reject) => {
        window.chrome.tabs.sendMessage(tab.id, message, {}, (message: any) => {
            resolve(message);
        })
    })
}

export const insertImage = async (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) => {
    const tab = await getCurrentTab();
    const message = {
        action: 'insertImage',
        content: base64
    };
    const blob = base64ToFile(base64, 'image.png');
    const clipboardItem = new ClipboardItem({ 'image/png': blob });
    navigator.clipboard.write([clipboardItem])
    return new Promise((resolve, reject) => {
        window.chrome.tabs.sendMessage(tab.id, message, {}, (message: any) => {
            resolve(message);
        })
    })
}

export const insertTable = async (values: string[][], options: ITableOption) => { }

export const getSelectedText = async (): Promise<string> => {
    return doc.selectedText
}

async function getCurrentTab() {
    const queryOptions = { active: true, lastFocusedWindow: true };
    // `tab` will either be a `tabs.Tab` instance or `undefined`.
    const [tab] = await window.chrome.tabs.query(queryOptions);
    return tab;
}

export const getDocumentContent = async () => {
    const tab = await getCurrentTab();
    const message = {
        action: 'getPageContent'
    };
    return new Promise((resolve, reject) => {
        window.chrome.tabs.sendMessage(tab.id, message, {}, (message: any) => {
            resolve(message?.content || "");
        })
    })
}

export const registSelectEvent = async (callback: (text: string, type: 'text' | 'image') => void) => {
    function onMessoange(message: any) {
        if (message.type === 'text') {
            if (callback) {
                doc.selectedText = message.selectedText
                callback(message.selectedText, 'text')
            }
        } else if (message.type === 'image' && message.src) {
            if (callback) {
                callback(message.src, 'image')
            }
        }
    }

    chrome?.runtime?.onMessage?.addListener(onMessoange);

    chrome?.storage?.local?.get('selectedText', (data) => {
        if (data.selectedText) {
            if (callback) {
                doc.selectedText = data.selectedText;
                callback(data.selectedText, 'text');
            }
            chrome.storage.local.remove('selectedText');
        } else if (data.selectedImage) {
            if (callback) {
                callback(data.selectedImage, 'image');
            }
            chrome.storage.local.remove('selectedImage');
        }
    });


    return function unregist() {
        chrome?.runtime?.onMessage?.removeListener(onMessoange)
    }

}

export const getSelectedImageInfo = () => {
    return;
}

export const deselect = () => {
    doc.selectedText = ''
}


export function runScript() {
    // eval(`(${code})()`);
}
export async function insertTitle() { }

export async function insertParagraph() { }


