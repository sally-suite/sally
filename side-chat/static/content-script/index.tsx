window.pdfjsLib = {}
window.XLSX = {}

import { debounce } from 'chat-list/utils'
import { render } from 'chat-list/apps/side/box'

const sendMessage = debounce(() => {
    const selectedText = window.getSelection().toString().trim();
    chrome?.runtime?.sendMessage({ type: 'text', selectedText: selectedText });
}, 500)

function registSelectEvent() {
    document.addEventListener('selectionchange', function (event) {
        sendMessage();
    })

}

function registImageEvent() {
    // document.addEventListener('mouseup', function (event: any) {
    //     // 获取目标元素的标签类型
    //     const targetElement = event.target;
    //     if (targetElement.tagName === 'IMG') {
    //         // image src转base64
    //         const image = targetElement as HTMLImageElement;
    //         const src = image.src;
    //         chrome.runtime.sendMessage({ type: 'image', src, alt: image.alt });
    //     }
    // });
    // chrome.contextMenus.create({ title: 'Sally', contexts: ['image'] }, () => {
    //     console.log('image')
    // })
}

function main() {
    registSelectEvent();
    registImageEvent();

}
main();
render();