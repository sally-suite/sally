/* eslint-disable @typescript-eslint/ban-ts-comment */
import React, { useEffect, useRef, useState } from 'react';

import { buildChatMessage, debounce, uuid } from 'chat-list/utils'

import styles from '../../index.module.css';
import { Loader2 } from 'lucide-react';
import useLocalStore from 'chat-list/hook/useChromeStore';
import cn from 'classnames';
import useMessages from 'chat-list/hook/useMesssages';
import { chat } from 'chat-list/service/message';
import { ChatMessageWithoutId } from 'chat-list/types/message';
import Checkbox from '../../checkbox'
import Markdown from '../../markdown';
import api from '@api/index'
import { SearchResult } from 'chat-list/types/search';
// import test from './test.md'

interface IChatListProps {
  selectedText?: string;
  className?: string;
  onClose: () => void;
}

type IStatus = 'inputing' | 'waitting' | 'done';

const App = (props: IChatListProps) => {
  const { onClose, selectedText } = props;
  const [status, setStatus] = useState<IStatus>('inputing');
  const statusRef = useRef<IStatus>('inputing');
  // const [lang, setLang] = useState(pageLanguage)
  const [inputText, setInputText] = useState(selectedText)

  const { value: source, setValue: setSource } = useLocalStore<'search' | 'wiki' | ''>('sally-explain-search', '');
  const { messages, appendMsg, updateMsg, resetList } = useMessages([]);

  const inputRef = useRef(null);
  const messagesRef = useRef(null);

  function setRefStatus(sta: IStatus) {
    statusRef.current = sta;
    setStatus(sta)
  }


  function reset() {
    setInputText('');
    resetList([])
    setStatus('inputing')
    statusRef.current = 'inputing';
    inputRef.current.focus();
  }

  async function getPageContent(keywords: string) {
    const results = await api.search({
      keyword: keywords
    }) as SearchResult[];
    const targets = results.filter(p => p.content || p.snippet);
    if (targets.length == 0) {
      return 'Search result is empty'
    }
    const reply = targets.map((item) => {
      return `URL:${item.url}\n\nTITLE:${item.title}\n\nCONTENT:\n${item.content || item.snippet}`
    }).join('\n\n');

    return `# SEARCH RESULT:\n\n${reply}`
  }

  function init() {

    async function onKeydown(event: any) {
      // console.log('onKeydown')

      if (event.key === 'Tab') {
        event.preventDefault();
        onSent();
      }

    }
    // 判断父元素是否有id为sally-input的元素
    const isSallyContainer = (element: any): boolean => {
      if (!element) return false;
      if (element.id === 'sally-container') return true;
      return isSallyContainer(element.parentElement);
    }

    document.body.addEventListener('keydown', onKeydown);
    // document.addEventListener('selectionchange', onSelection)


    return () => {
      document.body.removeEventListener('keydown', onKeydown);
      // document.removeEventListener('selectionchange', onSelection)
    }
  }

  const onSent = async () => {
    const inputText = inputRef.current.value;
    if (!inputText) {
      return;
    }
    setRefStatus('waitting');
    appendMsg(buildChatMessage(inputText, 'text', 'user'));
    setInputText('')
    const msgs = messages.map((item) => {
      return {
        role: item.role,
        content: item.content
      }
    });

    let newMsgs: any = msgs.concat([{ role: 'user', content: inputText }]);
    if (source === 'search') {
      const searchResult = await getPageContent(inputText);
      // \n\nSummarize above pages content, help user add footnotes to the citations.
      const content = `${searchResult}\n\nAnswer the user with reference to the search results,and add footnotes to the citations`
      const systemMsg = { role: 'system', content: content };
      newMsgs = [systemMsg].concat(newMsgs);
    } else if (source === 'wiki') {
      const searchResult = await getPageContent(`site:wikipedia.org ${inputText}`);
      // \n\nSummarize above pages content, help user add footnotes to the citations.
      const content = `${searchResult}\n\nAnswer the user with reference to the search results,and add footnotes to the citations`
      const systemMsg = { role: 'system', content: content };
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
        setRefStatus('done');
        (messagesRef.current as HTMLDivElement).scrollTop = (messagesRef.current as HTMLDivElement).scrollHeight;
      }
    })
  }
  const onClear = () => {
    reset();
  }

  const onOpen = () => {
    inputRef.current.focus();
    const textBox = inputRef.current;
    textBox.selectionStart = textBox.selectionEnd = selectedText.length;
  }
  const setSearchSource = (from: any) => {
    if (source === from) {
      setSource('');
    } else {
      setSource(from);
    }
  }
  useEffect(() => {
    const unregist = init();
    return () => {
      unregist();
    }
  }, [messages, source])

  useEffect(() => {
    onOpen();
  }, [])

  useEffect(() => {
    if (selectedText) {
      onSent();
    }
  }, [])

  useEffect(() => {
    setInputText(selectedText)
  }, [selectedText])

  return (
    <div>
      <div className={styles.topBar}>
        <Checkbox
          checked={source == 'search'}
          className={styles.checkboxInput}
          onChange={() => {
            setSearchSource('search');
          }}
        />
        <label htmlFor='search' className={styles.label}
          onClick={() => {
            setSearchSource('search');
          }}
        >
          Search
        </label>
        <Checkbox
          checked={source == 'wiki'}
          className={styles.checkboxInput}
          onChange={() => {
            setSearchSource('wiki');
          }}
        />
        <label htmlFor='wiki' className={styles.label}
          onClick={() => {
            setSearchSource('wiki');
          }}
        >
          Wiki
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
        <button disabled={status === 'waitting'} className={cn(styles.button, styles.primaryButton, status === 'waitting' ? styles.disabledButton : '')} onClick={onSent}>
          {
            status == 'waitting' && (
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
          Ctrl + E
        </button>
        <button className={styles.button} onClick={() => {
          onClose?.();
        }}>
          Close
        </button>
      </div>
      <div ref={messagesRef} className={styles.messages}>
        {
          messages.map((item) => {
            return (
              <div key={item._id} className={cn(styles.messageItem, item.role == 'user' ? styles.userMessage : '')}>
                <div className={styles.messageContent}>
                  <Markdown>
                    {item.content}
                  </Markdown>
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
