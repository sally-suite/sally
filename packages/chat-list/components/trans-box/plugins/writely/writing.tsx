/* eslint-disable @typescript-eslint/ban-ts-comment */
import React, { useRef, useState } from 'react';
import { ChevronLeft, CornerDownRight } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { SendButton } from 'chat-list/components/composer/Composer/SendButton';
import writing, { tools, searchImage, generateImage } from 'chat-list/service/writing'
import Markdown from '../../markdown';
import prompts from 'chat-list/service/writing/prompt';
import Loading from 'chat-list/components/loading';
import ReplaceAction from '../../actions/Replace';
import CopyAction from '../../actions/Copy';
import InsertAction from '../../actions/Insert';
import ReplayAction from '../../actions/Replay';

import { IPluginComponentProps } from '../types';
import { useTranslation } from 'react-i18next';
import { insertImage } from '../../utils/selection';

type IStatus = 'inputing' | 'processing' | 'completed';


const App = (props: IPluginComponentProps) => {
  const { selectedText = '', selectedRange } = props;
  const [outputText, setOutputText] = useState('');
  const [status, setStatus] = useState<IStatus>('inputing');
  const statusRef = useRef<IStatus>('inputing');
  const [inputText, setInputText] = useState('')
  const resultRef = useRef(null);
  const [currentAction, setCurrentAction] = useState<string>(null);
  const inputRef = useRef(null);
  const { t } = useTranslation(['side'])

  const onSent = async () => {
    if (!inputText) {
      return;
    }
    setStatus('processing');

    await writing(selectedText, inputText, (done, result) => {
      setOutputText(result.content);
      scrollToEnd();
      if (done) {
        setStatus('completed');
      }
    })
  }

  const scrollToEnd = () => {
    resultRef.current?.scrollTo({ top: resultRef.current?.scrollHeight, behavior: 'smooth' });
  }

  const onInsertImage = async (img: HTMLImageElement) => {
    await insertImage(selectedRange, img)
  }

  const onToolClick = async (tool: any) => {
    setStatus('processing');
    setCurrentAction(tool.code);
    if (tool.code == 'search_image') {
      const content = await searchImage(selectedText);
      setOutputText(content);
      setStatus('completed');
      return;
    } else if (tool.code == 'generate_image') {
      const content = await generateImage(selectedText);
      setOutputText(content);
      setStatus('completed');
      return;
    }

    const prompt = (prompts as any)?.[tool.code];
    await writing(selectedText, prompt, (done, result) => {
      if (!result.content) {
        return;
      }
      console.log(result.content)
      setOutputText(result.content);
      scrollToEnd();
      if (done) {
        setStatus('completed');
      }
    })
    // console.log(tool)
  }

  const regenerate = async () => {
    setStatus('processing');
    setOutputText('');
    const action = currentAction;
    const prompt = (prompts as any)?.[action];
    await writing(selectedText, prompt, (done, result) => {
      if (!result.content) {
        return;
      }
      setOutputText(result.content);
      scrollToEnd();
      if (done) {
        setStatus('completed');
      }
    })
    // console.log(tool)
  }

  return (
    <div className='text-base flex flex-col w-full'>
      {
        status === 'inputing' && (
          <>
            {
              selectedText.length > 0 && (
                <div className='px-1 text-sm text-gray-500 h-6 whitespace-nowrap overflow-hidden overflow-ellipsis'>
                  <CornerDownRight width={16} height={16} className='inline-block' />  [{selectedText.length}] {selectedText}
                </div>
              )
            }
            <div className=" relative flex flex-row items-center justify-center space-x-1">
              <Input
                ref={inputRef}
                className='h-8 outline-none focus:outline-none pr-6 rounded-sm'
                id="sally-input"
                value={inputText}
                onChange={e => {
                  e.stopPropagation();
                  setInputText(e.target.value);
                  if (status !== 'inputing') {
                    setOutputText('');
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
              ></Input>
              <SendButton
                onClick={onSent}
                disabled={!(inputText)}
                className=' absolute right-1 top-1/2 -translate-y-1/2'
              />
            </div>
            <div className='py-1 flex flex-col overflow-auto max-h-80'>
              {
                tools.map((tool, index) => {
                  const Icon = tool.icon;
                  return (
                    <div key={index}
                      className="h-8 flex-shrink-0 flex flex-row items-center justify-start space-x-1 hover:bg-slate-100 hover:cursor-pointer text-sm rounded-sm px-2"
                      onClick={onToolClick.bind(null, tool)}
                    >
                      <Icon height={16} width={16} className='inline-block' />
                      <span className='ml-1'>
                        {t(tool.code, { defaultValue: tool.name })}
                      </span>
                    </div>
                  )
                })
              }
            </div>
          </>

        )
      }
      {
        (status === 'processing' || status == 'completed') && (
          <div className='py-1 flex flex-col max-h-96'>
            <div className='flex flex-row items-center cursor-pointer text-sm' onClick={() => {
              setStatus('inputing');
              setOutputText('');
            }}>
              <ChevronLeft height={20} width={20} className='inline-block' />
              <span>
                {t('side:back')}
              </span>
            </div>

            {
              !outputText && (
                <div className='flex flex-row items-center justify-center'>
                  <Loading className='h-8' />
                </div>
              )
            }
            {
              outputText && (
                <div ref={resultRef} className='p-1 flex-1 overflow-auto'>
                  <Markdown copyContentBtn={false} onInsertImage={onInsertImage} >
                    {outputText}
                  </Markdown>
                </div>
              )
            }

          </div>
        )
      }
      {
        status === 'completed' && (
          <div className='flex flex-row space-x-2 items-center justify-center'>
            <ReplaceAction selectedRange={selectedRange} text={outputText} />
            <InsertAction selectedRange={selectedRange} text={outputText} />
            <CopyAction text={outputText} />
            <ReplayAction onClick={regenerate} />
          </div>
        )
      }
    </div>
  );
};

export default App;
