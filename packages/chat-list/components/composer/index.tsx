import React, {
  useRef,
  useState,
  useContext,
  useMemo,
  useCallback,
} from 'react';
import { Composer, ComposerHandle, ComposerProps } from './Composer';
import { ChatContext } from 'chat-list/store/chatContext';
import { IconButtonProps } from '@chatui/core';
// import { speechToText } from 'chat-list/service/message';
import { blobToBase64 } from 'chat-list/utils';
import { Eraser } from 'lucide-react';
import { ToolbarItemProps } from "./Composer/Toolbar";

type ChatComposerExtProps = {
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
    ...rest
  } = props;
  // const [isAccessoryOpen, setIsAccessoryOpen] = useState(false);
  const { plugin, setText, plugins, mode, setMode, appendMsg, resetList } =
    useContext(ChatContext);
  const [mentions] = useState(plugins.filter(p => p.action !== '/').map(p => ({ name: p.action, icon: p.icon, avatar: '', description: p.description })))

  const [toolbars] = useState(
    plugins
      .filter((p) => p.action != '/')
      .map((item) => {
        return {
          type: `/${item.action}`,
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
    await onSend(type, content);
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

  const onRecorderOutput = useCallback((text: string) => {
    setText(text);
  }, []);

  // const onImageSend = (file: any) => {
  //   console.log(file);
  // }

  const clearMemory = useCallback(() => {
    plugins.forEach((plg) => {
      if (plg.shortTermMemory) {
        plg.shortTermMemory = [];
      }
    })
  }, [plugins]);

  const leftActions: IconButtonProps[] = useMemo(() => {
    let leftActions: IconButtonProps[] = [];
    if (plugin && plugin.action !== '/') {
      leftActions = leftActions.concat([
        {
          icon: 'home',
          title: 'back to home',
          onClick: () => {
            onSend('text', '/');
            resetList([])
          },
        },
      ]);
      return leftActions;
    }
    // if (!plugin || plugin.action == '/') {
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
        icon: Eraser as any,
        title: 'Clean',
        onClick: () => {
          resetList([])
          clearMemory();
        },
      },
    ];
    return actions;
  }, []);
  console.log(plugin.accept)
  return (
    <>
      {/* {!isAccessoryOpen && (
        <Commands
          input={text}
          className=" absolute left-0 right-0"
          onSelect={onCommandSelect}
        />
      )} */}

      < div ref={inputPanelRef}>
        <Composer
          ref={inputRef}
          {...rest}
          accept={plugin.accept}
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
          toolbar={toolbars}
          onToolbarClick={onToolbarClick}
          onAccessoryToggle={onAccessoryToggle}
          mentions={mentions}
        // onImageSend={onImageSend}
        />
      </div >
    </>
  );
});
