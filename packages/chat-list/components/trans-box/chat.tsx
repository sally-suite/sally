/* eslint-disable @typescript-eslint/ban-ts-comment */
import React, { useEffect, useRef, useState } from 'react';

import { buildChatMessage, debounce, uuid } from 'chat-list/utils'

import styles from './index.module.css';
import { improveWriting } from 'chat-list/service/translate';
import { Copy, Languages, Loader2 } from 'lucide-react';
import LanguageList from 'chat-list/components/language-list/selector'
import useLocalStore from 'chat-list/hook/useLocalStore';
import cn from 'classnames';
import Switch from './switch'
import { getLanguage } from 'chat-list/data/translate/languages';
import { getToken } from 'chat-list/local/local';
import useMessages from 'chat-list/hook/useMesssages';
import { chat } from 'chat-list/service/message';
import { ChatMessageWithoutId, IChatMessages } from 'chat-list/types/message';
import CopyButton from 'chat-list/components/copy-button';
import Checkbox from './checkbox'

interface IChatListProps {
  selectedText?: string;
  className?: string;
  onClose: () => void;
}

type IStatus = 'inputing' | 'translating' | 'translated';

const pageLanguage = navigator.language || navigator.userLanguage;
let currentEditableElement: any = null;
let historyContent = '';


const App = (props: IChatListProps) => {
  const { onClose, selectedText } = props;
  const [translateText, setTranslateText] = useState('');
  const [status, setStatus] = useState<IStatus>('inputing');
  const statusRef = useRef<IStatus>('inputing');
  const transTextEle = useRef<HTMLDivElement>();
  // const [lang, setLang] = useState(pageLanguage)
  const [prompt, setPrompt] = useState('');
  const [inputText, setInputText] = useState(selectedText)
  const [open, setOpen] = useState(true);
  const [isAuth, setIsAuth] = useState(true);
  const [tip, setTip] = useState('Tab');
  const [mode, setMode] = useState<'select' | 'input'>('input');
  const [enable, setEnable] = useState(true);
  const isFixed = useRef(false);
  const { value: transInputEnable } = useLocalStore('trans-box-enable', true);

  const { value: chatWithPage, setValue: setChatWithPage } = useLocalStore<boolean>('chat-with-page', true);

  const { value: isTranslate, setValue: setIsTranslate } = useLocalStore<boolean>('trans-box-translate', true);
  const { value: lang, setValue: setLang } = useLocalStore<string>('trans-box-lang', pageLanguage);
  const { value: position, setValue: setPosition } = useLocalStore<{ top: number, left: number }>(`trans-box-pos`, { top: 'auto', bottom: 400, left: 40 });
  const { messages, appendMsg, updateMsg, resetList, prependMsgs } = useMessages([
    // { role: 'user', content: '你好' },
    // { role: 'assistant', content: '你好，有什么可以帮助你的吗？' }
  ]);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startY, setStartY] = useState(0);
  const [initialLeft, setInitialLeft] = useState(0);
  const [initialTop, setInitialTop] = useState(0);
  const editorRef = useRef(null);
  const inputRef = useRef(null);
  const messagesRef = useRef(null);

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
    setInputText('');
    resetList([])
    setStatus('inputing')
    statusRef.current = 'inputing';
    setTip('Tab');
    inputRef.current.focus();
  }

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

  function init() {

    async function onKeydown(event: any) {
      // console.log('onKeydown')
      if (!enable) {
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        onSent();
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
      if (selectedText) {
        setStatus('inputing');
        statusRef.current = 'inputing';
        setInputText(selectedText);
        setTip('Tab')
        setMode('select')
      }
    }

    document.body.addEventListener('keydown', onKeydown);
    document.addEventListener('selectionchange', onSelection)


    return () => {
      document.body.removeEventListener('keydown', onKeydown);
      document.removeEventListener('selectionchange', onSelection)
    }
  }

  const onSent = async () => {
    const inputText = inputRef.current.value;
    if (!inputText) {
      return;
    }
    setRefStatus('translating');
    appendMsg(buildChatMessage(inputText, 'text', 'user'));
    setInputText('')
    const msgs = messages.map((item) => {
      return {
        role: item.role,
        content: item.content
      }
    });

    let newMsgs: any = msgs.concat([{ role: 'user', content: inputText }]);
    if (chatWithPage) {
      const content = getPageContent();
      const systemMsg = { role: 'system', content: `You need answer quesitons based on current web page content.\nWEB PAGE CONTENT:\n"""${content}\n"""` };
      newMsgs = [systemMsg].concat(newMsgs);
    }

    let isAppend = false;
    const msg: ChatMessageWithoutId = { _id: uuid(), role: 'assistant', content: '' };

    chat({
      messages: newMsgs,
      temperature: 0.7,
      stream: true,
    }, (done, result) => {
      const content = result.content;
      if (!content) {
        return;
      }
      if (!isAppend) {
        isAppend = true;
        msg.content = content;
        appendMsg(msg);
        (messagesRef.current as HTMLDivElement).scrollTop = (messagesRef.current as HTMLDivElement).scrollHeight;

      } else {
        msg.content = content;
        updateMsg(msg._id, msg);
        (messagesRef.current as HTMLDivElement).scrollTop = (messagesRef.current as HTMLDivElement).scrollHeight;
      }
      if (done) {
        setRefStatus('translated');
        (messagesRef.current as HTMLDivElement).scrollTop = (messagesRef.current as HTMLDivElement).scrollHeight;
      }
    })
  }
  const onClear = () => {
    reset();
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
  }, [enable, messages, chatWithPage])

  useEffect(() => {
    checkAuth();
    reset();
  }, [])

  useEffect(() => {
    setInputText(selectedText)
  }, [selectedText])

  if (!transInputEnable) {
    return null;
  }

  return (
    <div>
      <div className={styles.topBar}>
        <Checkbox
          checked={chatWithPage}
          className={styles.checkboxInput}
          onChange={(checked) => {
            setChatWithPage(checked);
          }}
        />
        <label htmlFor='chat-with-page' className={styles.label}
          onClick={() => {
            setChatWithPage(!chatWithPage);
          }}
        >
          Chat with page
        </label>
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
          placeholder='Message Sally'
          className={styles.inputField}
          onSelect={(e) => e.stopPropagation()}
          onInput={e => e.stopPropagation()}
        />
      </div>
      <div className={styles.toolBar} >
        <button disabled={status === 'translating'} className={cn(styles.button, styles.primaryButton, status === 'translating' ? styles.disabledButton : '')} onClick={onSent}>
          {
            status == 'translating' && (
              <Loader2 height={16} width={16} style={{ flexShrink: 0 }} className={styles.rotate} />
            )
          }
          Tab
        </button>
        <button className={styles.button} onClick={onClear}>
          New chat
        </button>

        <div style={{ flex: 1 }}></div>
        <button className={styles.button} onClick={() => {
          onClose?.();
        }}>
          Ctrl + O
        </button>
        <button className={styles.button} onClick={() => {
          onClose?.();
        }}>
          Close
        </button>
      </div>
      <div ref={messagesRef} className={styles.messages}>
        {
          messages.map((item, index) => {
            return (
              <div key={item._id} className={cn(styles.messageItem, item.role == 'user' ? styles.userMessage : '')}>
                <div className={styles.messageContent}>
                  {item.content}
                  {
                    item.role == 'assistant' && (
                      <div className={styles.messageBar}>
                        <CopyButton content={item.content} />
                      </div>
                    )
                  }
                </div>
              </div>
            )
          })
        }
        {
          messages.length > 0 && (
            <div style={{ height: 20, }}></div>
          )
        }
      </div>
    </div>
  );
};

export default App;
