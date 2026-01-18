window.pdfjsLib = {}
window.XLSX = {}
window.echarts = {}
import '@webcomponents/webcomponentsjs/webcomponents-bundle'
import { debounce } from 'chat-list/utils'
import { render } from 'chat-list/apps/side/box'
import { insertText as insertTextToPage, insertImage as insertImageToPage } from 'chat-list/utils/writing'

let cloneRange: Range | null = null;

function getPageContent() {
    // 获取页面的文本内容,获取main获取artcile
    const article = document.querySelector('article');
    const main = document.querySelector('main');
    const pageContent = document.documentElement.innerText;
    if (article) {
        return article.innerText;
    }
    if (main) {
        return main.innerText;
    }
    return pageContent;
}

const sendMessage = debounce(() => {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
        cloneRange = selection.getRangeAt(0).cloneRange();
    }
    const selectedText = window.getSelection().toString().trim();
    try {
        chrome?.runtime?.sendMessage({ type: 'text', selectedText: selectedText });

    } catch (error) {
        console.error('Error sending message:', error);
    }
}, 500)

function registSelectEvent() {
    document.addEventListener('selectionchange', function (event) {
        sendMessage();
    })
    document.addEventListener('mouseup', function (event) {
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            cloneRange = selection.getRangeAt(0).cloneRange();
        }
    })
}


async function insertText(text: string, type: 'text' | 'html' = 'html') {
    // console.log(text)
    const selection = window.getSelection();
    // console.log(selection)
    if (selection.rangeCount > 0) {
        // console.log('selected')
        // const range = selection.getRangeAt(0).cloneRange();
        await insertTextToPage(cloneRange, text, type);
    }

    // const focusedElement = document.activeElement as any;

    // if (focusedElement.tagName === 'INPUT' || focusedElement.tagName === 'TEXTAREA') {
    //     // 插入文本到输入框
    //     const start = focusedElement.selectionStart;
    //     const end = focusedElement.selectionEnd;
    //     focusedElement.value = focusedElement.value.substring(0, start) + text + focusedElement.value.substring(end);
    //     // 将光标位置移动到插入文本后的末尾
    //     focusedElement.selectionStart = focusedElement.selectionEnd = start + text.length;

    //     // 创建并分发 input 事件
    //     const inputEvent = new Event('input', {
    //         bubbles: true,
    //         cancelable: true
    //     });
    //     focusedElement.dispatchEvent(inputEvent);

    //     // 创建并分发 change 事件
    //     const changeEvent = new Event('change', {
    //         bubbles: true,
    //         cancelable: true
    //     });
    //     focusedElement.dispatchEvent(changeEvent);
    // } else if (focusedElement.isContentEditable) {
    //     // 插入文本到 contentEditable 元素
    //     const sel = window.getSelection();
    //     if (sel.rangeCount > 0) {
    //         const range = sel.getRangeAt(0);
    //         range.deleteContents();
    //         const textNode = document.createTextNode(text);
    //         range.insertNode(textNode);
    //         // 将光标位置移动到插入文本后的末尾
    //         range.setStartAfter(textNode);
    //         range.setEndAfter(textNode);
    //         sel.removeAllRanges();
    //         sel.addRange(range);

    //         // 创建并分发 input 事件
    //         const inputEvent = new Event('input', {
    //             bubbles: true,
    //             cancelable: true
    //         });
    //         focusedElement.dispatchEvent(inputEvent);

    //         // 创建并分发 change 事件
    //         const changeEvent = new Event('change', {
    //             bubbles: true,
    //             cancelable: true
    //         });
    //         focusedElement.dispatchEvent(changeEvent);
    //     }
    // } else {
    //     // console.log('当前没有输入框或 contentEditable 的元素获得焦点');
    // }
}

async function insertImage(base64Image: string) {
    // console.log(base64Image)
    // const selection = window.getSelection();
    // if (selection.rangeCount > 0) {
    //     // console.log('selected')
    //     // const range = selection.getRangeAt(0).cloneRange();
    //     // const range = selection.getRangeAt(0);

    // }
    await insertImageToPage(cloneRange, null, base64Image);
}

function registGetDomEvent() {
    chrome?.runtime?.onMessage?.addListener((request, sender, sendResponse) => {
        if (request.action === 'getPageContent') {
            const content = getPageContent();
            sendResponse({ type: 'getPageContent', content })
        } else if (request.action === 'insertText') {
            window.focus();
            const content = request.content as string;
            const type = request.type as string;
            insertText(content, type as any).then(() => {
                sendResponse({ status: 'success' })
            }).catch((err: any) => {
                sendResponse({ status: 'error', message: err.message })
            });
            return true;
        } else if (request.action === 'insertImage') {
            const content = request.content as string;
            insertImage(content).then(() => {
                sendResponse({ status: 'success' })
            }).catch((err: any) => {
                sendResponse({ status: 'error', message: err.message })
            });
            return true;
        }
    })
}

function main() {
    registGetDomEvent();
    registSelectEvent();

}
main();
render();
