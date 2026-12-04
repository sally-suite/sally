import { render } from 'chat-list/apps/side/box'
import translate from './translate'


function init() {
    document.addEventListener('DOMContentLoaded', function () {
        const translationPopup = document.getElementById('translation-popup');
        const pageLanguage = navigator.language || navigator.userLanguage;
        let currentEditableElement: any = null;
        let historyContent = '';

        document.body.addEventListener('focusin', function (event: any) {
            const tagName = event.target.tagName.toLowerCase();
            if (tagName === 'input' || tagName === 'textarea' || event.target.isContentEditable) {
                currentEditableElement = event.target;
                historyContent = currentEditableElement.textContent.trim(); // 保存当前文本内容作为历史内容
            }
        });

        document.body.addEventListener('focusout', function (event: any) {
            const tagName = event.target.tagName.toLowerCase();
            if (tagName === 'input' || tagName === 'textarea' || event.target.isContentEditable) {
                currentEditableElement = null;
            }
        });

        document.body.addEventListener('input', async function (event) {
            if (!currentEditableElement) return;

            const newText = currentEditableElement.value || currentEditableElement.textContent.trim();
            const cursorPosition = getCursorPosition(currentEditableElement);
            const isAtEnd = cursorPosition === newText.length;

            if (isAtEnd) { // 只有在光标在元素末尾时触发翻译
                const diffText = getDiffText(historyContent, newText);
                if (diffText) {
                    try {
                        const translation = await translate(diffText, pageLanguage); // 调用翻译函数
                        translationPopup.innerText = translation;
                        translationPopup.style.display = 'block';

                        // positionPopupNearCursor(translationPopup, currentEditableElement);
                        const rect = currentEditableElement.getBoundingClientRect();
                        const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
                        const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;

                        translationPopup.style.top = `${rect.top - translationPopup.offsetHeight}px`;
                        translationPopup.style.left = `${rect.left + scrollLeft}px`;


                    } catch (error) {
                        console.error('翻译失败:', error);
                        translationPopup.style.display = 'none';
                    }
                } else {
                    translationPopup.style.display = 'none';
                }
            }
        });

        document.body.addEventListener('keydown', async function (event) {
            if (event.key === 'Tab' && currentEditableElement) {
                event.preventDefault();
                const newText = currentEditableElement.value || currentEditableElement.textContent.trim();
                const translation = translationPopup.innerText;
                const replacedText = replaceDiffText(historyContent, newText, translation);
                if (currentEditableElement.tagName.toLowerCase() === 'input' || currentEditableElement.tagName.toLowerCase() === 'textarea') {
                    currentEditableElement.value = replacedText;
                } else {
                    currentEditableElement.textContent = replacedText;
                }
                translationPopup.style.display = 'none';
                historyContent = currentEditableElement.value || currentEditableElement.textContent.trim(); // 更新历史内容

                moveCursorToEnd(currentEditableElement);
            }
        });

        function getDiffText(oldText: string, newText: string) {
            const minLength = Math.min(oldText.length, newText.length);
            let diffIndex = 0;
            while (diffIndex < minLength && oldText[diffIndex] === newText[diffIndex]) {
                diffIndex++;
            }
            return newText.slice(diffIndex).trim();
        }

        function replaceDiffText(oldText: string, newText: string, translationText: string) {
            const diffText = getDiffText(oldText, newText);
            if (diffText.length === 0) {
                return oldText;
            }
            return newText.replace(diffText, translationText);
        }

        function getCursorPosition(element: { tagName: string; selectionStart: any; }) {
            if (element.tagName.toLowerCase() === 'input' || element.tagName.toLowerCase() === 'textarea') {
                return element.selectionStart;
            } else {
                const selection = window.getSelection();
                return selection.focusOffset;
            }
        }
        function moveCursorToEnd(element: any) {
            if (element.tagName.toLowerCase() === 'input' || element.tagName.toLowerCase() === 'textarea') {
                const length = element.value.length;
                element.setSelectionRange(length, length);
            } else {
                const range = document.createRange();
                const selection = window.getSelection();
                range.selectNodeContents(element);
                range.collapse(false);
                selection.removeAllRanges();
                selection.addRange(range);
            }
        }

    });
}



export default function () {
    // init();
    render();
}