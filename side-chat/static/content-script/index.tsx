// content_script.js
import './regist-menu';

function registSelectEvent() {
    document.addEventListener('mouseup', function (event) {
        const selectedText = window.getSelection().toString().trim();
        // 发送消息给插件
        chrome.runtime.sendMessage({ type: 'text', selectedText: selectedText });
    });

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