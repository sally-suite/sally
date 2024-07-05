/* eslint-disable @typescript-eslint/ban-ts-comment */
import React, { useEffect, useRef, useState } from 'react';
import styles from './index.module.css';
import { translate } from 'chat-list/service/translate';
import { Loader2 } from 'lucide-react';
import LanguageList from 'chat-list/components/language-list/selector'
import useChromeStore from 'chat-list/hook/useChromeStore';

import cn from 'classnames';
import { getLanguage } from 'chat-list/data/translate/languages';
import Checkbox from './checkbox'

interface IChatListProps {
  selectedText: string;
  className?: string;
  onClose: () => void;
}

type IStatus = 'inputing' | 'translating' | 'translated';

const App = (props: IChatListProps) => {
  const { onClose, selectedText } = props;
  const [translateText, setTranslateText] = useState('');
  const [status, setStatus] = useState<IStatus>('inputing');
  const statusRef = useRef<IStatus>('inputing');
  const transTextEle = useRef<HTMLDivElement>();
  // const [lang, setLang] = useState(pageLanguage)
  const [inputText, setInputText] = useState(selectedText)
  const [tip, setTip] = useState('Tab');
  const { value: lang, setValue: setLang } = useChromeStore<string>('trans-box-lang', 'none');

  const inputRef = useRef(null);

  function setRefStatus(sta: IStatus) {
    statusRef.current = sta;
    setStatus(sta)
  }


  function reset() {
    setInputText('')
    setTranslateText('');
    setStatus('inputing')
    statusRef.current = 'inputing';
    setTip('Tab');
    inputRef.current.focus();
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

  function init() {

    async function onKeydown(event: any) {

      if (event.key === 'Tab') {
        if (!lang || lang === 'none') {
          return;
        }
        // console.log(event.key)
        event.preventDefault();
        if (statusRef.current === 'inputing') {
          setRefStatus('translating');

          const diffText = inputRef.current.value;
          const language = getLanguage(lang)
          await translate({
            text: diffText,
            language,
            tone: 'formal',
            isTranslate: true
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
        await copyContent(translation);
        setTip('Copied');
      }

    }


    document.body.addEventListener('keydown', onKeydown);

    return () => {

      document.body.removeEventListener('keydown', onKeydown);
    }
  }
  const onLanChange = (value: string) => {
    setLang(value);

  }
  const onSent = async () => {
    if (!lang || lang === 'none') {
      return;
    }
    const inputText = inputRef.current.value;
    if (!inputText) {
      return;
    }
    setRefStatus('translating');
    const diffText = inputText;
    const language = getLanguage(lang)
    await translate({
      text: diffText,
      language,
      tone: 'formal',
      isTranslate: true,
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
  const onOpen = () => {
    inputRef.current.focus();
    const textBox = inputRef.current;
    textBox.selectionStart = textBox.selectionEnd = selectedText.length;
  }
  const onCopy = async () => {
    const translation = translateText;
    const content = translation.replace(/^\s+|\s+$/g, '');
    await copyContent(content);
    setTip('Copied');
  }


  useEffect(() => {
    const unregist = init();
    return () => {
      unregist();
    }
  }, [lang])

  useEffect(() => {
    if (selectedText && lang !== 'none') {
      onSent();
    }
  }, [lang])

  useEffect(() => {
    onOpen();
  }, [selectedText])

  useEffect(() => {
    setInputText(selectedText)
  }, [selectedText])

  return (
    <div>
      <div className={styles.topBar}>
        <LanguageList className={styles.langList} value={lang} onChange={onLanChange} />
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
        <button disabled={status === 'translating'} className={cn(styles.button, styles.primaryButton, status === 'translating' ? styles.disabledButton : '')} onClick={onSent}>
          {
            status == 'translating' && (
              <Loader2 height={16} width={16} style={{ flexShrink: 0 }} className={styles.rotate} />
            )
          }
          Tab
        </button>
        <button className={styles.button} onClick={onClear}>
          Reset
        </button>
        {
          translateText && (
            <>
              <button className={styles.button} onClick={onCopy}>
                {tip === 'Copied' ? tip : 'Copy'}
              </button>
            </>
          )
        }

        <div style={{ flex: 1 }}></div>
        <button className={styles.button} onClick={() => {
          onClose?.();
        }}>
          Ctrl + T
        </button>
        <button className={styles.button} onClick={() => {
          onClose?.();
        }}>
          Close
        </button>
      </div>
      <div className={styles.textWarper}>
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
    </div>
  );
};

export default App;
