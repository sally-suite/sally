import React, {
  useRef,
  useState,
  useContext,
  useMemo,
  useCallback,
} from 'react';
import { Composer, ComposerHandle, ComposerProps } from './Composer';
import { ChatContext } from 'chat-list/store/chatContext';
import Commands from 'chat-list/components/commands';
import { IconButtonProps, ToolbarItemProps } from '@chatui/core';
import { speechToText } from 'chat-list/service/message';
import { blobToBase64, buildChatMessage } from 'chat-list/utils';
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
  const [visible, setVisible] = useState(false);
  const [bottom, setBottom] = useState(0);
  const [isAccessoryOpen, setIsAccessoryOpen] = useState(false);
  const { plugin, setText, sendMsg, plugins, mode, setMode, appendMsg } =
    useContext(ChatContext);
  const [toolbars] = useState(
    plugins
      .filter((p) => p.action != '/')
      .map((item) => {
        return {
          type: item.action,
          title: item.action,
          icon: item.icon,
        };
      })
  );
  const inputPanelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef(null);
  const placeholder = plugin
    ? `${plugin.placeholder || plugin.description}`
    : oldPlaceholder;
  const showPanel = () => {
    const chatFooter = document.getElementsByClassName('ChatFooter')[0];
    const rect = chatFooter.getBoundingClientRect();
    const inputHeight = rect.height;
    const botm = inputHeight + 5;
    setBottom(botm);
    setVisible(true);
  };
  const onInputChange = (value: string, e: any) => {
    if (value == '') {
      setVisible(false);
    }
    if (value.startsWith('/')) {
      showPanel();
    }
    if (onChange) {
      onChange(value, e);
    }
    // setInput(value);
  };
  const onCommandSelect = (cmd: string) => {
    setVisible(false);
    setText('');
    onSend('text', cmd);
    // setMode(cmd);
  };
  const onSendMessage = (type: string, content: string) => {
    setVisible(false);
    onSend(type, content);
    setTimeout(() => {
      const input: HTMLInputElement = document.querySelector('.Composer-input');
      input.focus();
    }, 1000);
  };
  const onToolbarClick = (item: ToolbarItemProps) => {
    sendMsg('text', item.type);
  };
  const onAccessoryToggle = (isAccessoryOpen: boolean) => {
    setIsAccessoryOpen(isAccessoryOpen);
  };

  const transToText = async (audioBlob: Blob) => {
    const base64 = await blobToBase64(audioBlob);

    try {
      const pre = text;
      if (pre == '') {
        inputRef.current.setPlaceholder('Wait a moment, please.');
      }
      const result = await speechToText(base64);
      setText(pre + ' ' + result);
    } finally {
      inputRef.current.setPlaceholder(placeholder);
    }
  };

  const onRecorderEnd = ({
    data,
    duration,
  }: {
    data: Blob;
    duration: number;
  }) => {
    console.log(duration);
    console.log(text);
    const val = inputRef.current.getText();
    if (!val) {
      transToText(data);
    }
  };
  const onRecorderOutput = (text: string) => {
    setText(text);
  };

  const leftActions: IconButtonProps[] = useMemo(() => {
    let leftActions: IconButtonProps[] = [];
    if (plugin && plugin.action !== '/') {
      leftActions = leftActions.concat([
        {
          icon: 'home',
          title: 'back to home',
          onClick: () => {
            onSend('text', '/');
          },
        },
      ]);
      return leftActions;
    }
    if (!plugin || plugin.action == '/') {
      leftActions = leftActions.concat([
        {
          icon: 'lamp',
          style: {
            color: mode === 'plugin' ? 'var(--brand-1)' : '#999',
            // fontSize: '1rem',
          },
          title: `${mode == 'plugin' ? 'disable' : 'enable'} plugin mode`,
          onClick: () => {
            setMode(mode === 'plugin' ? 'chat' : 'plugin');
            appendMsg(
              buildChatMessage(
                `${
                  mode == 'plugin'
                    ? 'Close plugin mode.'
                    : 'Open plugin mode, Your request may be handled by the plugin.'
                } `,
                'text',
                'system'
              )
            );
          },
        },
      ]);
    }
    return leftActions;
  }, [mode, plugin]);

  return (
    <>
      {!isAccessoryOpen && (
        <Commands
          input={text}
          visible={visible}
          className=" absolute left-0 right-0"
          style={{
            bottom,
            zIndex: 200,
          }}
          onSelect={onCommandSelect}
        />
      )}

      <div ref={inputPanelRef}>
        <Composer
          ref={inputRef}
          {...rest}
          text={text}
          placeholder={placeholder}
          rightActions={[]}
          leftActions={leftActions}
          recorder={{
            canRecord: true,
            onEnd: onRecorderEnd,
            onOutput: onRecorderOutput,
          }}
          onSend={onSendMessage}
          onChange={onInputChange}
          toolbar={toolbars}
          onToolbarClick={onToolbarClick}
          onAccessoryToggle={onAccessoryToggle}
        />
      </div>
    </>
  );
});
