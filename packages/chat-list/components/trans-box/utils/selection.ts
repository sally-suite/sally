import { copyByClipboard } from "chat-list/utils";
import { SelectedRange } from "../plugins/types";



const restoreRange = (selectedRange: SelectedRange) => {
    const selection = window.getSelection()
    selection.removeAllRanges()
    if (selectedRange instanceof Range) {
        selection.addRange(selectedRange)
        return 'range';
    } else {
        const element = selectedRange.element as HTMLInputElement;
        const start = selectedRange.start;
        const end = selectedRange.end;
        element.setSelectionRange(start, end);
        element.focus();
        return 'input'
    }
}

export const replace = async (selectedRange: SelectedRange, text?: string) => {
    await copyByClipboard(text);
    const selection = restoreRange(selectedRange)
    if (selection == 'input') {
        return document.execCommand('insertText', false, text)
    } else {
        // don't know why. but at first time settimeout excute paste actions, everything works as expected
        // if (this.textPasted) {
        console.log('paste')
        // document.execCommand('paste', true, text)
        // } else {
        setTimeout(() => {
            document.execCommand('paste', true, text)
            // this.textPasted = true
        }, 100)
        // }
    }
}

export const insert = async (selectedRange: SelectedRange, text?: string) => {
    await copyByClipboard(text);
    const inputNode = restoreRange(selectedRange)

    if (inputNode == 'input') {
        const selection = window.getSelection()
        selection.collapseToEnd()
        return document.execCommand('insertText', false, text)
    } else {
        const selection = window.getSelection()
        selection.collapseToEnd()
        setTimeout(() => {
            document.execCommand('paste', true, text)
        }, 100)
    }
}

export const insertImage = (selectedRange: SelectedRange, img: HTMLDivElement) => {

    if (!img) {
        return;
    }

    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(new Range());
    s.getRangeAt(0).selectNode(img);

    // TODO: use clipboard to copy
    document.execCommand('copy');

    s.removeAllRanges();

    const inputNode = restoreRange(selectedRange)

    if (inputNode == 'range') {
        const selection = window.getSelection()
        selection.collapseToEnd()
        setTimeout(() => {
            document.execCommand('paste')
        }, 100)
    }
};
