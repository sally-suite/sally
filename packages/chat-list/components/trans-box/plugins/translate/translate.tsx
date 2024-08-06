/* eslint-disable @typescript-eslint/ban-ts-comment */
import React, { useEffect, useRef, useState } from 'react';
import styles from '../../index.module.css';
import { translate } from 'chat-list/service/translate';
import LanguageList from 'chat-list/components/language-list/selector'
import useChromeStore from 'chat-list/hook/useChromeStore';
import { getLanguage } from 'chat-list/data/translate/languages';
import Loading from 'chat-list/components/loading';
import ReplaceAction from '../../actions/Replace';
import CopyAction from '../../actions/Copy';
import InsertAction from '../../actions/Insert';
import ReplayAction from '../../actions/Replay';
import { IPluginComponentProps } from '../types';
import { SendButton } from 'chat-list/components/composer/Composer/SendButton';
import { Textarea } from 'chat-list/components/ui/textarea';

type IStatus = 'inputing' | 'translating' | 'translated';

const App = (props: IPluginComponentProps) => {
  const { selectedRange, selectedText } = props;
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

  const onLanChange = (value: string) => {
    setLang(value);

  }
  const onSent = async () => {
    if (!lang || lang === 'none') {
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


  useEffect(() => {
    if (selectedText && lang !== 'none') {
      onSent();
    }
  }, [lang])

  useEffect(() => {
    setInputText(selectedText);
  }, [selectedText])

  return (
    <div className='text-base flex flex-col w-full'>
      <div className={styles.topBar}>
        <LanguageList className={styles.langList} value={lang} onChange={onLanChange} />
      </div>
      {/* {
        selectedText.length > 0 && (
          <div className='p-1 my-1 rounded-sm h-8 flex flex-row items-center px-1 w-full text-sm text-gray-500  max-h-12 bg-gray-100'>
            <CornerDownRight width={16} height={16} className='inline-block' />
            <span className='flex-1 whitespace-nowrap overflow-hidden overflow-ellipsis'>
              [{selectedText.length}] {selectedText}
            </span>
          </div>
        )
      } */}
      <div className=" relative flex flex-row items-center justify-center space-x-1">
        <Textarea
          rows={2}
          ref={inputRef}
          className='h-8 outline-none focus:outline-none pr-6 rounded-sm'
          id="sally-input"
          value={inputText}
          onChange={e => {
            e.stopPropagation();
            setInputText(e.target.value);
            if (status !== 'inputing') {
              setStatus('inputing')
              statusRef.current = 'inputing';
            }
          }}
          placeholder='Ask Sally to...'
          onSelect={(e) => e.stopPropagation()}
          onInput={e => e.stopPropagation()}
          onKeyDown={(e) => {
            if ((!e.ctrlKey && !e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              onSent();
            }
          }}
        ></Textarea>
        <SendButton
          onClick={onSent}
          disabled={!(inputText)}
          className=' absolute right-1 bottom-1'
        />
      </div>

      <div className="flex flex-col">
        {
          status === 'translating' && (
            <div className='flex w-full flex-row items-center justify-center'>
              <Loading className='h-8' />
            </div>
          )
        }
        {
          (status == 'translated' && translateText) && (
            <div className={styles.selectedTextWarper}>
              <span ref={transTextEle} className={styles.selectedText}  >
                {translateText || ''}
              </span>
            </div>
          )
        }
      </div>
      {
        status === 'translated' && (
          <div className='flex flex-row space-x-2 items-center justify-center'>
            <ReplaceAction selectedRange={selectedRange} text={translateText} />
            <InsertAction selectedRange={selectedRange} text={translateText} />
            <CopyAction text={translateText} />
            <ReplayAction onClick={onSent} />
          </div>
        )
      }
    </div>
  );
};

export default App;
