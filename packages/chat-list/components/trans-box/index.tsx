/* eslint-disable @typescript-eslint/ban-ts-comment */
import React, { useEffect, useRef, useState } from 'react';

import { debounce } from 'chat-list/utils'

import styles from './index.module.css';
import { improveWriting } from 'chat-list/service/translate';
import { Languages, Loader2 } from 'lucide-react';
import LanguageList from 'chat-list/components/language-list/selector'
import useLocalStore from 'chat-list/hook/useLocalStore';
import cn from 'classnames';
import Switch from './switch'
import { getLanguage } from 'chat-list/data/translate/languages';
import { getToken } from 'chat-list/local/local';

interface IChatListProps {
  className?: string;
  onClose: () => void;
}

type IStatus = 'inputing' | 'translating' | 'translated';

const pageLanguage = navigator.language || navigator.userLanguage;
let currentEditableElement: any = null;
let historyContent = '';


const App = (props: IChatListProps) => {
  const { onClose } = props;
  const [translateText, setTranslateText] = useState('');
  const [status, setStatus] = useState<IStatus>('inputing');
  const statusRef = useRef<IStatus>('inputing');
  const transTextEle = useRef<HTMLDivElement>();
  // const [lang, setLang] = useState(pageLanguage)
  const [prompt, setPrompt] = useState('');
  const [inputText, setInputText] = useState('')
  const [open, setOpen] = useState(true);
  const [isAuth, setIsAuth] = useState(true);
  const [tip, setTip] = useState('Tab');
  const [mode, setMode] = useState<'select' | 'input'>('input');
  const [enable, setEnable] = useState(true);
  const isFixed = useRef(false);
  const { value: transInputEnable } = useLocalStore('trans-box-enable', true);
  const { value: expand, setValue: setExpand } = useLocalStore<boolean>('trans-box-expand', true);
  const { value: emoji, setValue: setEmoji } = useLocalStore<boolean>('trans-box-emoji', true);
  const { value: grammar, setValue: setGrammar } = useLocalStore<boolean>('trans-box-grammar', true);

  const { value: isTranslate, setValue: setIsTranslate } = useLocalStore<boolean>('trans-box-translate', true);
  const { value: lang, setValue: setLang } = useLocalStore<string>('trans-box-lang', pageLanguage);
  const { value: position, setValue: setPosition } = useLocalStore<{ top: number, bottom: number, left: number }>(`trans-box-pos`, { top: 'auto', bottom: 400, left: 40 });

  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startY, setStartY] = useState(0);
  const [initialLeft, setInitialLeft] = useState(0);
  const [initialTop, setInitialTop] = useState(0);
  const editorRef = useRef(null);
  const inputRef = useRef(null);

  const handleMouseDown = (e: any) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    setStartX(e.pageX);
    setStartY(e.pageY);
    setInitialLeft(editorRef.current.offsetLeft);
    setInitialTop(editorRef.current.offsetTop);
    // setStartWidth(editorRef.current.offsetWidth);
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;

    const deltaX = e.pageX - startX;
    const deltaY = e.pageY - startY;

    editorRef.current.style.left = `${initialLeft + deltaX}px`;
    editorRef.current.style.top = `${initialTop + deltaY}px`;
    editorRef.current.style.bottom = 'auto';
    // 加入边界检查，禁止拖拽到屏幕外
    if (editorRef.current.offsetLeft < 0) {
      editorRef.current.style.left = '0px';
    }
    if (editorRef.current.offsetTop < 0) {
      editorRef.current.style.top = '0px';
    }
    if (editorRef.current.offsetLeft + editorRef.current.offsetWidth > window.innerWidth) {
      editorRef.current.style.left = `${window.innerWidth - editorRef.current.offsetWidth}px`;
    }
    if (editorRef.current.offsetTop + editorRef.current.offsetHeight > window.innerHeight) {
      editorRef.current.style.top = `${window.innerHeight - editorRef.current.offsetHeight}px`;
    }


  }

  const handleMouseUp = () => {
    setIsDragging(false);
    isFixed.current = (true)
    const screenHeight = window.innerHeight;
    setPosition({
      // bottom: screenHeight - editorRef.current.offsetTop - editorRef.current.offsetHeight,
      top: editorRef.current.offsetTop,
      left: editorRef.current.offsetLeft
    });
    editorRef.current.style.top = 'auto'
    isFixed.current = true;
  };

  // 当鼠标离开编辑器区域时，也停止拖动
  const handleMouseLeave = () => {
    setIsDragging(false);
  };


  React.useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.addEventListener('mouseleave', handleMouseLeave);
    } else {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', handleMouseLeave);
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [isDragging]);



  function setRefStatus(sta: IStatus) {
    statusRef.current = sta;
    setStatus(sta)
  }

  async function checkAuth() {
    const token = await getToken();
    if (!token) {
      setIsAuth(false);
    } else {
      setIsAuth(true);
    }
  }
  function reset() {
    if (currentEditableElement) {
      historyContent = currentEditableElement.value || currentEditableElement.textContent.trim(); // 更新历史内容
    } else {
      historyContent = '';
    }
    setInputText('')
    setTranslateText('');
    setStatus('inputing')
    statusRef.current = 'inputing';
    setTip('Tab');
  }
  async function copyContent(content: string) {
    const textBlob = new Blob([content], {
      type: 'text/plain',
    });
    await navigator.clipboard.write([
      new ClipboardItem({
        [textBlob.type]: textBlob,
      }),
    ]);
  }
  function moveCursorToEnd(element: any) {
    try {
      if (!element) {
        return;
      }
      if (element.tagName.toLowerCase() === 'input' || element.tagName.toLowerCase() === 'textarea') {
        const length = element.value.length;
        element.setSelectionRange(length, length);
      } else {
        const range = document.createRange();
        const selection = window.getSelection();

        // Move cursor to the end of the element
        range.selectNodeContents(element);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);

        // Ensure the element is focused
        element.focus();
      }
    } catch (e) {
      // console.log(e)
    }

  }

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
    const diffTextRegex = new RegExp(`${diffText}$`);
    return newText.replace(diffTextRegex, translationText);
  }
  const inertOrCopy = async (translation: string) => {
    if (
      currentEditableElement
      && (currentEditableElement.tagName.toLowerCase() === 'input' || currentEditableElement.tagName.toLowerCase() === 'textarea')

    ) {
      const newText = currentEditableElement.value;
      const replacedText = replaceDiffText(historyContent, newText, translation);
      currentEditableElement.value = replacedText || translation;
      // editorRef.current.style.display = 'none';
      historyContent = currentEditableElement.value; // 更新历史内容

      moveCursorToEnd(currentEditableElement);
      setTip('Inserted');

    }
    else if (currentEditableElement && currentEditableElement.contentEditable) {
      const newText = currentEditableElement.textContent.trim();

      const diffText = getDiffText(historyContent, newText);

      // replaceTextUsingInnerHTML(currentEditableElement, diffText, translation)
      // insertTextAtCursor(currentEditableElement, replacedText || translation)
      replaceTextInContentEditable(currentEditableElement, diffText, translation)
      historyContent = currentEditableElement.textContent.trim(); // 更新历史内容
      // console.log(historyContent)
      // console.log('historyContent', historyContent)
      moveCursorToEnd(currentEditableElement);
      await copyContent(translation);
      setTip('Copied');
    }
    else {

      const content = translation.replace(/^\s+|\s+$/g, '');
      await copyContent(content);

      historyContent = currentEditableElement?.value || currentEditableElement?.textContent.trim() || ''; // 更新历史内容
      // console.log(historyContent)
      moveCursorToEnd(currentEditableElement);
      setTip('Copied');
    }
  }
  const insertContent = async (translation: string) => {
    if (
      currentEditableElement
      && (currentEditableElement.tagName.toLowerCase() === 'input' || currentEditableElement.tagName.toLowerCase() === 'textarea')
    ) {
      // 对于输入框和文本域，在光标位置插入文本
      const start = currentEditableElement.selectionStart;
      const end = currentEditableElement.selectionEnd;
      const value = currentEditableElement.value;
      currentEditableElement.value = value.substring(0, start) + translation + value.substring(end);
      // 更新光标位置
      currentEditableElement.selectionStart = currentEditableElement.selectionEnd = start + translation.length;
    } else {
      // 对于 contenteditable 元素，在光标位置插入文本
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const textNode = document.createTextNode(translation);
        range.insertNode(textNode);
        // 移动光标到插入文本的末尾
        range.setStartAfter(textNode);
        range.setEndAfter(textNode);
        sel.removeAllRanges();
        sel.addRange(range);
      } else {
        // 如果没有光标位置，将文本追加到内容末尾
        replaceTextInContentEditable(currentEditableElement, '', translation);
      }
    }
    // 触发 input 事件
    currentEditableElement.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function replaceTextUsingInnerHTML(element: any, searchText: string, replaceText: string) {
    // // 获取当前的HTML内容
    // const html = element.innerHTML;

    // // 使用正则表达式替换文本
    // console.log(searchText)
    // console.log(replaceText)
    // const regex = new RegExp(searchText, 'g');
    // const newHtml = html.replace(regex, replaceText);

    // // 设置替换后的HTML内容
    // element.innerHTML = newHtml;

    const html = element.innerHTML;

    // 逆向查找并替换，只替换一次
    const lastIndex = html.lastIndexOf(searchText);
    if (lastIndex !== -1) {
      const before = html.substring(0, lastIndex);
      const after = html.substring(lastIndex + searchText.length);
      const newHtml = before + replaceText + after;

      // 设置替换后的HTML内容
      element.innerHTML = newHtml;
    }

    element.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function insertTextAtCursor(editor: any, text: string) {
    // 创建一个range对象并设置为编辑器的结尾
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);

    // 创建一个text节点并插入到range中
    const textNode = document.createTextNode(text);
    range.insertNode(textNode);

    // 移动光标到新文本的结尾
    range.setStartAfter(textNode);
    range.setEndAfter(textNode);

    // 将range应用到selection对象
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);

    // 触发input事件，以便编辑器可以更新其状态
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function replaceTextInContentEditable(element: any, searchText: string, replaceText: string) {
    if (searchText === "") {
      const span = document.createElement('span');
      span.innerHTML = replaceText;
      element.appendChild(span);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    function walkTree(node: any) {
      let child, next;

      switch (node.nodeType) {
        case 1: // Element
        case 9: // Document
        case 11: // Document fragment
          child = node.firstChild;
          while (child) {
            next = child.nextSibling;
            walkTree(child);
            child = next;
          }
          break;

        case 3: // Text node
          handleText(node);
          break;
      }
    }

    function handleText(textNode: any) {
      const value = textNode.nodeValue;
      const index = value.indexOf(searchText);
      if (index === -1) return;

      const span = document.createElement('span');
      span.innerHTML = value.split(searchText).join(replaceText);

      // Replace the text node with the span node
      textNode.parentNode.replaceChild(span, textNode);
    }

    walkTree(element);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function init() {
    const translationPopup = editorRef.current;
    function focusin(event: any) {
      // console.log('focusin')
      if (!enable) {
        return;
      }
      if (event.target.id === 'sally-input') {
        return;
      }
      const tagName = event.target.tagName.toLowerCase();
      if (tagName === 'input' || tagName === 'textarea' || event.target.isContentEditable) {
        // console.log(event.target.isContentEditable)
        currentEditableElement = event.target;
        historyContent = currentEditableElement.value || currentEditableElement.textContent.trim(); // 更新历史内容
      }
    }
    function focusout(event: any) {
      // const tagName = event.target.tagName.toLowerCase();
      // if (tagName === 'input' || tagName === 'textarea' || event.target.isContentEditable) {
      //   currentEditableElement = null;
      //   historyContent = '';
      // }
    }

    const onInput = debounce(async () => {
      // console.log('input')
      if (!enable) {
        return;
      }
      // console.log(currentEditableElement)
      if (!currentEditableElement) return;
      const newText = currentEditableElement.value || currentEditableElement.textContent.trim();
      if (!newText) {
        setInputText('');

        historyContent = '';
        return;
      }
      if (newText.length <= historyContent.length) {
        // setInputText('');
        historyContent = newText;
        return;
      }
      // const cursorPosition = getCursorPosition(currentEditableElement);

      // const isAtEnd = cursorPosition >= newText.length;
      // console.log(isAtEnd)
      //if (isAtEnd) { // 只有在光标在元素末尾时触发翻译
      // console.log('dif', historyContent, newText)

      const diffText = getDiffText(historyContent, newText);

      if (diffText) {
        try {
          setInputText(diffText);
          setRefStatus('inputing');
          setTip('Tab');
          setMode('input')
          translationPopup.style.display = 'flex';
          // positionPopupNearCursor(translationPopup, currentEditableElement);
          const rect = currentEditableElement.getBoundingClientRect();
          // const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
          // const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
          if (!isFixed.current) {
            const screenHeight = window.innerHeight;
            if (rect.top - translationPopup.offsetHeight - 4 > 0) {
              translationPopup.style.bottom = `${screenHeight - rect.top + 10}px`;
              translationPopup.style.left = `${rect.left}px`;
            } else {
              translationPopup.style.bottom = `${screenHeight - rect.top - translationPopup.offsetHeight - 10}px`;
              translationPopup.style.left = `${rect.left + rect.width + 10}px`;
            }
            translationPopup.style.top = `auto`;
            translationPopup.style.right = `auto`;
          }


        } catch (error) {
          // console.error('翻译失败:', error);
          // translationPopup.style.display = 'none';
        }
      } else {
        // translationPopup.style.display = 'none';
      }
      // }
    }, 100);

    async function onKeydown(event: any) {
      // console.log('onKeydown')
      if (!enable) {
        return;
      }
      if (event.key === 'Tab') {
        console.log(event.key)
        event.preventDefault();
        if (statusRef.current === 'inputing') {
          setRefStatus('translating');

          const diffText = inputRef.current.value;
          const language = getLanguage(lang)
          await improveWriting({
            text: diffText, language,
            tone: 'formal',
            isTranslate,
            expand,
            prompt,
            emoji,
            grammar
          }, (done, result) => {
            const content = result.content;
            if (content) {
              setTranslateText(content);
            }
            if (done && content) {
              setRefStatus('translated');
            }
          });

          return;
        }
        const translation = transTextEle.current.innerText;
        await inertOrCopy(translation);
      }

    }
    const onSelection = () => {
      // console.log('onSelection')
      if (!enable) {
        return;
      }

      const activeElement = document.activeElement;
      if (activeElement && (activeElement.id == ('sally-input'))) {
        return;
      }
      const selections = window.getSelection();
      const selectedText = selections.toString().trim();
      // console.log(selectedText)
      if (selectedText) {
        setStatus('inputing');
        statusRef.current = 'inputing';
        // setTranslateText(selectedText);
        setInputText(selectedText);

        // const rect = selections.getRangeAt(0).getBoundingClientRect();
        // if (!isFixed.current) {

        //   translationPopup.style.top = `auto`;
        //   translationPopup.style.left = `auto`;
        //   translationPopup.style.bottom = `10px`;
        //   translationPopup.style.right = `10px`;
        // }
        // translationPopup.style.display = 'flex';
        setTip('Tab')
        setMode('select')
      }
    }

    function getCursorPosition(element: { tagName: string; selectionStart: any; }) {
      if (element.tagName.toLowerCase() === 'input' || element.tagName.toLowerCase() === 'textarea') {
        return element.selectionStart;
      } else {
        const selection = window.getSelection();
        return selection.focusOffset;
      }
    }


    document.body.addEventListener('focusin', focusin);
    document.body.addEventListener('focusout', focusout);
    document.body.addEventListener('input', onInput);
    document.body.addEventListener('keydown', onKeydown);
    document.addEventListener('selectionchange', onSelection)


    return () => {
      document.body.removeEventListener('focusin', focusin);
      document.body.removeEventListener('focusout', focusout);
      document.body.removeEventListener('input', onInput);
      document.body.removeEventListener('keydown', onKeydown);
      document.removeEventListener('selectionchange', onSelection)
    }
  }
  const onLanChange = (value: string) => {
    setLang(value);
  }
  const onSent = async () => {
    setRefStatus('translating');
    const diffText = inputText;
    const language = getLanguage(lang)
    await improveWriting({
      text: diffText, language,
      tone: 'formal', isTranslate, expand, prompt, emoji, grammar
    }, (done, result) => {
      const content = result.content;
      setTranslateText(content);
      if (done && content) {
        setRefStatus('translated');
      }
    });
  }
  const onClear = () => {
    reset();
  }
  const onCopy = async () => {
    const translation = translateText;
    const content = translation.replace(/^\s+|\s+$/g, '');
    await copyContent(content);
    setTip('Copied');
  }
  const onInsert = async () => {
    const translation = translateText;
    const content = translation.replace(/^\s+|\s+$/g, '');
    await insertContent(content);
    setTip('Inserted');
    reset();
  }

  const toggleEnable = () => {
    reset();
    setEnable(!enable)
  }

  function openSidePanel() {
    //eslint-disable-next-line @typescript-eslint/ban-ts-comment
    //@ts-ignore
    chrome?.runtime?.sendMessage({ action: "openSidePanel" });
  }

  useEffect(() => {
    const unregist = init();
    return () => {
      unregist();
    }
  }, [isTranslate, expand, prompt, lang, enable, emoji])
  useEffect(() => {
    checkAuth();
    reset();
  }, [])

  if (!transInputEnable) {
    return null;
  }

  return (
    <div onSelect={(e) => e.stopPropagation()}
      onSelectCapture={e => e.stopPropagation()}
      onInput={(e) => e.stopPropagation()}
      // onInputCapture={e => e.stopPropagation()}
      onFocus={(e) => e.stopPropagation()}
      onFocusCapture={(e) => e.stopPropagation()}
    >

      {/* <textarea className='border' /> */}
      <div ref={editorRef} className={styles.transBox} id="translation-popup"
        style={{
          top: `${position.top}px`,
          // bottom: `${position.bottom}px`,
          left: `${position.left}px`,
        }}
      >
        <div className={styles.handBar} onMouseDown={handleMouseDown}>
          <span className={styles.hand}>
            ==
          </span>
        </div>

        {/* {
          mode == 'select' && (
            <div className={styles.inputBar}>
              <input
                id="sally-input"
                value={prompt}
                onChange={e => {
                  e.stopPropagation();
                  setPrompt(e.target.value)
                }}
                placeholder='Other tasks (optional)'
                className={styles.inputField} type="text"
                onSelect={(e) => e.stopPropagation()}
                onInput={e => e.stopPropagation()}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key == 'Enter') {
                    onSent();
                  }
                }}
              />
            </div>
          )
        } */}
        <div className={styles.topBar}>
          <input
            id="translate"
            type="checkbox"
            checked={isTranslate}
            className={styles.checkboxInput}
            onChange={(e) => {
              setIsTranslate(e.target.checked);
            }}
          />
          {/* <Languages height={16} width={16} style={{ marginRight: '5px' }} /> */}
          <LanguageList value={lang} onChange={onLanChange} />
          <input
            id="expand"
            type="checkbox"
            checked={expand}
            style={{
              marginLeft: '8px'
            }}
            className={styles.checkboxInput}
            onChange={(e) => {
              setExpand(e.target.checked);
            }}
          />
          <label htmlFor='expand' className={styles.label}>
            Expand
          </label>
          <input
            id="emoji"
            type="checkbox"
            style={{
              marginLeft: '8px'
            }}
            checked={emoji}
            className={styles.checkboxInput}
            onChange={(e) => {
              setEmoji(e.target.checked);
            }}
          />
          <label htmlFor='emoji' className={styles.label}>
            Emoji
          </label>
          <input
            id="grammar"
            type="checkbox"
            style={{
              marginLeft: '8px'
            }}
            checked={grammar}
            className={styles.checkboxInput}
            onChange={(e) => {
              setGrammar(e.target.checked);
            }}
          />
          <label htmlFor='grammar' className={styles.label}>
            Grammar
          </label>

          {/* <button className={cn(styles.button, enable ? styles.enable : styles.disable)} onClick={toggleEnable}>
            {enable ? 'Disable' : 'Enable'}
          </button>
          <div style={{ flex: 1 }}> </div> */}
          {/* <Switch checked={enable} className={styles.switch} onChange={toggleEnable} /> */}
        </div>
        <div className={styles.inputBar}>
          <textarea
            ref={inputRef}
            rows={4}
            id="sally-input"
            value={inputText}
            onChange={e => {
              e.stopPropagation();
              setInputText(e.target.value)
            }}
            placeholder='Input text here or select text from web page'
            className={styles.inputField}
            onSelect={(e) => e.stopPropagation()}
            onInput={e => e.stopPropagation()}
          />
        </div>
        <div className={styles.toolBar} >
          {/* <span className={styles.sentButton} onClick={onSent}>
            <SendHorizontal />
          </span> */}

          <button disabled={status === 'translating'} className={cn(styles.button, styles.primaryButton, status === 'translating' ? styles.disabledButton : '')} onClick={onSent}>
            Tab
          </button>
          <button className={styles.button} onClick={onClear}>
            Reset
          </button>
          {
            translateText && (
              <>
                <button className={styles.button} onClick={onCopy}>
                  Copy
                </button>
                <button className={styles.button} onClick={onInsert}>
                  Insert
                </button>
              </>
            )
          }

          <div style={{ flex: 1 }}></div>
          <button className={styles.button} onClick={() => {
            onClose?.();
          }}>
            Ctrl + i
          </button>
          <button className={styles.button} onClick={() => {
            onClose?.();
          }}>
            Close
          </button>
        </div>
        <div className={styles.textWarper}>
          {
            status == 'translating' && (
              <Loader2 height={20} width={20} style={{ flexShrink: 0 }} className={styles.rotate} />
            )
          }
          {/* {
            (status == 'inputing' || status == 'translated') && (
              <span className={styles.tab}>
                {tip}
              </span>
            )
          } */}
          {/* {
            !translateText && (
              <div className={styles.selectedTextWarper}>
                <span ref={transTextEle} className={styles.placehoder}  >
                  Input content in some textbox or select some text.
                </span>
              </div>

            )
          } */}
          {
            translateText && (
              <div className={styles.selectedTextWarper}>
                <span style={{
                  float: 'left'
                }}>
                  [{translateText.length}]
                </span>
                <span ref={transTextEle} className={styles.selectedText}  >
                  {translateText}
                </span>
              </div>

            )
          }

          {/* <span onClick={onClose} className={styles.close} >
            <XCircle height={16} width={16} color='#6b7280' />
          </span> */}
        </div>
        <div className={styles.handBar} onMouseDown={handleMouseDown}>
          <span className={styles.hand}>
            ==
          </span>
        </div>
        {
          !isAuth && (
            <div className={styles.alert}>
              You are not logged in. Please open the Side Panel to log in.  <button className={styles.button} onClick={openSidePanel}>
                Open
              </button>
            </div>
          )
        }
      </div>

    </div>
  );
};

export default App;
