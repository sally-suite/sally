import React, {
  useRef,
  useState,
  useContext,
  useMemo,
  useCallback,
} from 'react';
import { Composer, ComposerHandle, ComposerProps } from './Composer';
import { ChatContext } from 'chat-list/store/chatContext';
import { UserContext } from 'chat-list/store/userContext'
import { IconButtonProps } from '@chatui/core';
// import { speechToText } from 'chat-list/service/message';
import { Eraser, Volume2, VolumeX, Twitter, Youtube, HelpCircle } from 'lucide-react';
import { ToolbarItemProps } from "./Composer/Toolbar";
import ModelSelect from 'chat-list/components/model-select';
import { GptModel } from 'chat-list/types/chat';
import QuickReply from 'chat-list/components/quick-reply'
import Tooltip from 'chat-list/components/tooltip'
import Modal from 'chat-list/components/modal'
import OpenaiSetting from 'chat-list/components/openai-setting'
import GeminiSetting from 'chat-list/components/gemini-setting'

import LicenseSetting from 'chat-list/components/license-setting'
import { GPT_LIMIT_NUM } from 'chat-list/config/constant';
import SelectedText from 'chat-list/components/selected-text';
import SelectedRange from 'chat-list/components/selected-range';
// import Icon from '../icon';
import { QuickReplyItem } from 'chat-list/types/message';
// import PluginSetting from 'chat-list/components/plugin-setting'
// eslint-disable-next-line @typescript-eslint/ban-types
type ChatComposerExtProps = {};

type IChatComposerProps = ComposerProps &
  React.RefAttributes<ComposerHandle> &
  ChatComposerExtProps;

export default React.memo(function ChatComposer(props: IChatComposerProps) {
  const {
    text,
    onSend,
    onChange,
    placeholder: oldPlaceholder,
    ...rest
  } = props;
  // const [isAccessoryOpen, setIsAccessoryOpen] = useState(false);
  const { plugin, setText, plugins, platform, docType, mode, model, setModel, mute, setMute, resetList, appendMsg, setTyping, replies, quickReply } =
    useContext(ChatContext);
  const { gptFreelimit, user, loading: gitLimitLoading } = useContext(UserContext);
  const [alert, setAlert] = useState({
    open: false,
    title: '',
    content: ''
  })
  const [mentions] = useState(plugins
    .filter(p => p.action != plugin.action)
    .map(p => ({ name: p.action, icon: p.icon, avatar: '', description: p.shortDescription })))

  // const [toolbars] = useState(
  //   plugins
  //     .filter(p => p.render)
  //     .map((item) => {
  //       return {
  //         type: `/${item.action}`,
  //         title: item.action,
  //         icon: item.icon,
  //       };
  //     })
  // );
  const [showSelectedContent, setShowSelectedContent] = useState(true);
  const [selectContent, setSelectContent] = useState('');
  const inputPanelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef(null);
  const placeholder = plugin
    ? `${plugin.placeholder || plugin.description}`
    : oldPlaceholder;

  const onInputChange = (value: string, e: any) => {

    if (onChange) {
      onChange(value, e);
    }
    // setInput(value);
  };
  const onCommandSelect = (cmd: string) => {
    setText('');
    onSend('text', cmd);
  };

  const onSendMessage = async (type: string, content: string) => {
    setText('');
    if (type === 'text') {
      if (selectContent) {
        await onSend(type, selectContent + '\n' + content);
        setShowSelectedContent(false);
        return;
      }
    }
    await onSend(type, content);
    setShowSelectedContent(false);

    setTimeout(() => {
      const input: HTMLInputElement = document.querySelector('.Composer-input');
      input.focus();
    }, 1000);
  };
  const onToolbarClick = (item: ToolbarItemProps) => {
    onSend('text', item.type);
  };
  const onAccessoryToggle = (isAccessoryOpen: boolean) => {
    // setIsAccessoryOpen(isAccessoryOpen);
  };

  // const transToText = async (audioBlob: Blob) => {
  //   const base64 = await blobToBase64(audioBlob);

  //   try {
  //     const pre = text;
  //     if (pre == '') {
  //       inputRef.current.setPlaceholder('Wait a moment, please.');
  //     }
  //     const result = await speechToText(base64);
  //     setText(pre + ' ' + result);
  //   } finally {
  //     inputRef.current.setPlaceholder(placeholder);
  //   }
  // };

  // const onRecorderEnd = ({
  //   data,
  //   // duration,
  // }: {
  //   data: Blob;
  //   duration: number;
  // }) => {
  // const val = inputRef.current.getText();
  // if (!val) {
  //   transToText(data);
  // }
  // };

  const onRecorderOutput = useCallback((input: string) => {
    setText(text + input);
  }, [text]);

  // const onImageSend = (file: any) => {
  //   console.log(file);
  // }

  const clearMemory = useCallback(() => {
    plugins.forEach((plg) => {
      plg.shortTermMemory = [];
      plg.memory = [];
    })
  }, [plugins]);

  const onModelChange = (value: GptModel) => {
    if (user.state == 'free' && value === 'gpt-4') {
      setModel('gpt-3.5-turbo');
      setAlert({
        open: true,
        title: '',
        content: 'Sorry~ The free trial only works with GPT3.5.'
      })
      return;
    }
    console.log(value)
    setModel(value)
  }

  const onAlertClose = () => {
    setAlert({ open: false, title: '', content: '' })
  }

  const onSelectContent = (value: string) => {
    setSelectContent(value);
    setShowSelectedContent(true);
  }
  const onSelectRange = () => {
    setShowSelectedContent(true);
  }
  const onQuickReply = (item: QuickReplyItem, index: number) => {
    quickReply(item, index);
    setShowSelectedContent(false);
  }
  const leftActions: IconButtonProps[] = useMemo(() => {
    let leftActions: IconButtonProps[] = [];
    if (plugin && plugin.action !== 'sally') {
      leftActions = leftActions.concat([
        {
          icon: '👱‍♀️',
          title: 'Back to Sally',
          onClick: () => {
            onSend('text', '/');
            resetList([])
          },
        },
      ]);
      return leftActions;
    }
    // if (!plugin || plugin.action == 'sally') {
    //   leftActions = leftActions.concat([
    //     {
    //       icon: 'lamp',
    //       style: {
    //         color: mode === 'plugin' ? 'var(--brand-1)' : 'var(--gray-1)',
    //         // fontSize: '1rem',
    //       },
    //       title: `${mode == 'plugin' ? 'disable' : 'enable'} plugin mode`,
    //       onClick: () => {
    //         setMode(mode === 'plugin' ? 'chat' : 'plugin');
    //         appendMsg(
    //           buildChatMessage(
    //             `${mode == 'plugin'
    //               ? 'Close plugin mode.'
    //               : 'Open plugin mode, Your request may be handled by the plugin.'
    //             } `,
    //             'text',
    //             'system'
    //           )
    //         );
    //       },
    //     },
    //   ]);
    // }
    return leftActions;
  }, [mode, plugin]);


  const rightActions: IconButtonProps[] = useMemo(() => {
    const actions: IconButtonProps[] = [
      {
        icon: mute ? VolumeX : Volume2,
        title: mute ? 'Umute' : 'Mute',
        onClick: () => {
          setTyping(false);
          appendMsg({
            role: 'user',
            content: mute ? 'Okay, you guys keep talking.' : 'Okay, you guys, stop talking!',
            type: 'text',
            position: 'right',
            _id: Date.now() + ''
          })
          setMute(!mute)
        },
      },
      {
        icon: Eraser as any,
        title: 'Clean Messages',
        onClick: () => {
          resetList([])
          clearMemory();
        },
      },
    ];
    return actions;
  }, [mute]);
  return (
    <div className=' border-t pt-1'>
      {/* {!isAccessoryOpen && (
        <Commands
          input={text}
          className=" absolute left-0 right-0"
          onSelect={onCommandSelect}
        />
      )} */}

      {
        platform === 'office' && docType === 'doc' && showSelectedContent && (
          <SelectedText onSelect={onSelectContent} />
        )
      }
      {
        platform === 'office' && docType === 'sheet' && showSelectedContent && (
          <SelectedRange onSelect={onSelectRange} />
        )
      }
      {/* {
        platform === 'google' && docType === 'sheet' && (
        
        )
      } */}
      {/* <PluginSetting onChange={() => void 0} /> */}
      <div className='px-1 relative'>
        <QuickReply items={replies} quickReply={onQuickReply} />
      </div>
      < div ref={inputPanelRef} className='p-1 pt-0'>
        <Composer
          ref={inputRef}
          {...rest}
          fileConfig={plugin.fileConfig}
          text={text}
          placeholder={placeholder}
          rightActions={rightActions}
          leftActions={leftActions}
          recorder={{
            canRecord: true,
            // onEnd: onRecorderEnd,
            onOutput: onRecorderOutput,
          }}

          onSend={onSendMessage}
          onChange={onInputChange}
          toolbar={[]}
          onToolbarClick={onToolbarClick}
          onAccessoryToggle={onAccessoryToggle}
          mentions={mentions}
        // onImageSend={onImageSend}
        />
        {/* <div className='flex flex-row p-1 text-sm justify-between'>
          <span className='text-sm'>
            Upgrade
          </span>
          <span>
            <Twitter height={14} width={14} />
          </span>
        </div> */}
      </div >
      <div className='flex flex-row px-1 pb-1 justify-between items-center text-gray-500'>
        <div className='flex flex-row items-center'>
          <ModelSelect list={plugin?.models || []} value={model} onChange={onModelChange} />
          {
            user.state === 'free' && model.startsWith('gpt') && (
              <OpenaiSetting />
            )
          }
          {
            model.startsWith('gemini') && (
              <GeminiSetting />
            )
          }
          {
            platform == 'office' && (
              <LicenseSetting />
            )
          }
        </div>
        <div className='flex flex-row items-center'>
          {
            !gitLimitLoading && user.state === 'free' && (
              <>
                <Tooltip tip={
                  <div className='flex flex-col justify-center items-center'>
                    <p>
                      Remaining:{Number((GPT_LIMIT_NUM - gptFreelimit).toFixed(0))} calls
                    </p>
                    <a className='link' target='_blank' rel="noreferrer" href="https://www.sheet-chat.site/#pricing" > Plans & Pricing </a>
                  </div>}>
                  <span className=' block text-xs mr-2 rounded-full border px-2'>
                    {Number((GPT_LIMIT_NUM - gptFreelimit).toFixed(0))}
                  </span>
                </Tooltip>
                <Tooltip tip='Sponsor me $1 to make it better!'>
                  <a target='_blank' rel="noreferrer" href="https://buy.stripe.com/3cs7ujd7g0OJ68o3cf" >🤝</a>
                </Tooltip>
              </>
            )
          }
          {/* {
            !gitLimitLoading && user.state === 'paid' && user.gpt === 1 && model == 'gpt-4' && (
              <Tooltip tip={`Remaining: ${Number((GPT4_LIMIT_NUM - gpt4limit).toFixed(0))} GPT4 calls`}>
                <span className=' block text-xs mr-2 rounded-full border px-2'>
                  {Number((GPT4_LIMIT_NUM - gpt4limit).toFixed(0))}
                </span>
              </Tooltip>
            )
          }
          {
            user.state === 'paid' && user.gpt === 1 && model == 'gpt-3.5-turbo' && (
              <Tooltip tip={`Remaining: ${gpt3limit} GPT3.5 calls`}>
                <span className=' block text-xs mr-2 rounded-full border px-2'>
                  {Number((GPT3_LIMIT_NUM - gpt3limit).toFixed(0))}
                </span>
              </Tooltip>
            )
          } */}
          <Tooltip tip='Technical Support'>
            <a target='_blank' rel="noreferrer" href="https://discord.gg/PJq3Mdwp">
              <HelpCircle width={16} height={16} className="ml-2" />
            </a>
          </Tooltip>
          <Tooltip tip='Video Tutorials'>
            <a target='_blank' rel="noreferrer" href="https://www.youtube.com/watch?v=TQgIkTNJxpo&list=PLmp7C8iNFkNBQpmjUyVONTUmgg1EaBHTD">
              <Youtube width={16} height={16} className="ml-2" />
            </a>
          </Tooltip>
          <Tooltip tip='Follow Sheet Chat'>
            <a target='_blank' rel="noreferrer" href="https://twitter.com/sheetchat_x">
              <Twitter width={16} height={16} className="ml-2" />
            </a>
          </Tooltip>

        </div>
      </div>
      <Modal
        open={alert.open}
        title={alert.title}
        onClose={onAlertClose}
        showConfirm={false}
      >
        {alert.content}
      </Modal>
    </div>
  );
});
