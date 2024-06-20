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
    function onMessoange(message: any) {
        // console.log(message)
        if (message.type === 'text') {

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
    }

    chrome?.runtime?.onMessage?.addListener(onMessoange);

    chrome?.storage?.local?.get('selectedText', (data) => {
        if (data.selectedText) {
            if (callback) {
                doc.selectedText = data.selectedText;
                callback(data.selectedText, 'text');
            }
            chrome.storage.local.remove('selectedText');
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


