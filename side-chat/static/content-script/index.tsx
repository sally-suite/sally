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

}

function main() {
    registSelectEvent();
    registImageEvent();

}
main();
render();