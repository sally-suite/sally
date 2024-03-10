import React, {
  useRef,
  useState,
  useContext,
  useMemo,
  useCallback,
  useEffect,
} from 'react';
import { Composer, ComposerHandle, ComposerProps } from './Composer';
import { ChatContext } from 'chat-list/store/chatContext';
import { IconButtonProps } from 'chat-list/components/icon-button';
// import { speechToText } from 'chat-list/service/message';
import { Eraser, MessageSquarePlus, Plus, Volume2, VolumeX } from 'lucide-react';
import { ToolbarItemProps } from "./Composer/Toolbar";
import QuickReply from 'chat-list/components/quick-reply'

import SelectedText from 'chat-list/components/selected-text';
import SelectedRange from 'chat-list/components/selected-range';
// import Icon from '../icon';
import { QuickReplyItem } from 'chat-list/types/message';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import prompt from 'chat-list/data/prompts'
import i18n from 'chat-list/locales/i18n';

// import PluginSetting from 'chat-list/components/plugin-setting'
// eslint-disable-next-line @typescript-eslint/ban-types
type ChatComposerExtProps = {
  canRecord: boolean;
};

type IChatComposerProps = ComposerProps &
  React.RefAttributes<ComposerHandle> &
  ChatComposerExtProps;

export default React.memo(function ChatComposer(props: IChatComposerProps) {
  const {
    text,
    onSend,
    onChange,
    placeholder: oldPlaceholder,
    canRecord,
    hideMention,
    ...rest
  } = props;
  // const [isAccessoryOpen, setIsAccessoryOpen] = useState(false);
  const { plugin, setText, plugins, platform, docType, mode, model, setModel, mute,
    setMute, resetList, appendMsg, setTyping, replies, quickReply,
    colAgents,
  } =
    useContext(ChatContext);
  const navigate = useNavigate();
  const { t } = useTranslation();


  const [mentions, setMentions] = useState([])

  const [toolbars, setToolbars] = useState([]);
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
      const input: HTMLInputElement = document.querySelector('.composer-input');
      if (input) {
        input.focus();
      }
    }, 1000);
  };
  const onToolbarClick = (item: ToolbarItemProps) => {
    if (item.type == '$add$') {
      navigate('/create-agent');
      return;
    }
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
        title: mute ? t('base:common.mute') : t('base:common.mute'),
        onClick: () => {
          setTyping(false);
          appendMsg({
            role: 'user',
            content: mute ? t('base:common.unmute.message') : t('base:common.mute.message'),
            type: 'text',
            position: 'right',
            _id: Date.now() + ''
          })
          setMute(!mute)
        },
      },
      {
        icon: MessageSquarePlus as any,
        title: 'New chat',
        onClick: () => {
          resetList([])
          clearMemory();
        },
      },
    ];
    return actions;
  }, [mute]);

  useEffect(() => {
    if (colAgents) {
      const list = plugins
        .filter(p => colAgents.some(a => a.id == p.action && a.enable))
        .map(p => ({ name: p.action, avatar: p.icon, description: p.shortDescription }));

      const extendAgens = plugins.filter(p => p.isCustom)
        .map(p => ({ name: p.action, avatar: p.icon, description: p.description }));

      setMentions(list.concat(extendAgens));
    }

  }, [plugins, colAgents]);

  useEffect(() => {
    const plgs = plugins
      .filter(p => p.action == 'sally' || p.isCustom)
      .map((item) => {
        return {
          type: `@${item.action}`,
          title: item.action,
          icon: item.icon,
        };
      });
    setToolbars(plgs.concat([{ type: '$add$', title: 'Create', icon: Plus }]))
  }, [plugins])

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
            canRecord: canRecord,
            // onEnd: onRecorderEnd,
            onOutput: onRecorderOutput,
          }}

          onSend={onSendMessage}
          onChange={onInputChange}
          toolbar={toolbars}
          onToolbarClick={onToolbarClick}
          onAccessoryToggle={onAccessoryToggle}
          mentions={mentions}
          prompts={docType === 'doc' ? prompt[i18n.resolvedLanguage as any] || prompt['en-US'] : []}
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
    </div>
  );
});
