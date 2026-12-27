import React, {
  useRef,
  useState,
  useMemo,
  useCallback,
  useEffect,
} from 'react';
import { Composer, ComposerHandle, ComposerProps } from './Composer';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useActiveRunStatus } from 'chat-list/store/chat-core/run-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { platform as getPlatform } from 'chat-list/utils';
import { stopChatAgent } from 'chat-list/utils/chat-agent';
import { IconButtonProps } from 'chat-list/components/icon-button';
import { ToolbarItemProps } from "./Composer/Toolbar";
import QuickReply from 'chat-list/components/quick-reply';
import { QuickReplyItem } from 'chat-list/types/message';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import GoogleDrive from 'chat-list/components/drive-google';
import Commands from 'chat-list/components/commands';
// eslint-disable-next-line @typescript-eslint/ban-types
type ChatComposerExtProps = {
  context?: React.ReactNode;
  canRecord: boolean;
  hideMute?: boolean;
  hideNewChat?: boolean;
  suppressAgentMention?: boolean;
};

type IChatComposerProps = ComposerProps &
  React.RefAttributes<ComposerHandle> &
  ChatComposerExtProps;

export default React.memo(function ChatComposer(props: IChatComposerProps) {
  const {
    text,
    onSend,
    onChange,
    placeholder,
    canRecord,
    hideMute = false,
    hideNewChat = false,
    suppressAgentMention = false,
    ...rest
  } = props;
  // 精确订阅各 store 切片（不再订阅整个 ChatContext，避免无关状态变化触发重渲染）
  const plugin = useAgentStore((s) => s.plugin);
  const plugins = useAgentStore((s) => s.plugins);
  const colAgents = useAgentStore((s) => s.colAgents);
  const replies = useAgentStore((s) => s.replies);
  const setText = useComposerStore((s) => s.setText);
  const fileList = useComposerStore((s) => s.fileList);
  const setFileList = useComposerStore((s) => s.setFileList);
  const mute = useComposerStore((s) => s.mute);
  const { status, typing } = useActiveRunStatus();
  const platform = useMemo(() => getPlatform(), []);
  const navigate = useNavigate();
  const { t } = useTranslation();
  // Sub-agent delegation (design §6.6 v2): synthetic child session ids embed '#sub-'.
  // v1 was read-only; v2 续聊 opens the composer — sending starts a fresh main
  // run on the childSessionId (server treats it as runKind='main', no orphan
  // watcher, no agent_sub_runs row). usage still attributes via the child's
  // Session.parentSessionId for billing aggregation.
  const isSubSessionView = String(plugin?.conversationId ?? '').includes('#sub-');
  const [toolbars, setToolbars] = useState([]);
  const inputPanelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef(null);

  const onInputChange = (value: string, e: any) => {

    if (onChange) {
      onChange(value, e);
    }
  };

  const onSendMessage = async (type: string, content: string) => {
    // Sub-agent delegation (design §6.6 v2): child sessions now allow 续聊 — sending
    // starts a fresh main run on childSessionId. The server treats it as a
    // normal session run (runKind='main'), so no orphan watcher / sub-run row.
    setText('');
    if (type === 'text') {
      await onSend(type, content);
      return;
    }
    await onSend(type, content);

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
  const onAccessoryToggle = () => {
  };


  const onRecorderOutput = useCallback((input: string) => {
    setText(text + input);
  }, [text]);


  const onQuickReply = (item: QuickReplyItem, index: number) => {
    chatActions.quickReply(item, index);
  };

  const onFilesChange = (files: File[]) => {
    setFileList(files);
  };

  const onFileSelect = useCallback(async (files: File[]) => {

    const oldFiles = fileList.filter((file: File) => !files.some((item: File) => item.name === file.name && item.size === file.size));
    const newFiles = oldFiles.concat(files);
    setFileList(newFiles);
  }, [fileList]);

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();

    const clipboardData = e.clipboardData || (window as any).clipboardData;
    // const items = clipboardData.items;
    const files = clipboardData.files;
    const filesArray = Array.from(files) as File[];
    if (filesArray.length > 0) {
      setFileList([...fileList, ...filesArray]);
    }
  };
  const handleDrop = (e) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    const filesArray = Array.from(files) as File[];
    setFileList([...fileList, ...filesArray]);
  };
  const onStop = useCallback(() => {
    stopChatAgent(chatActions.stopAgent, plugin);
  }, [plugin]);

  const leftActions: IconButtonProps[] = useMemo(() => {
    let leftActions: IconButtonProps[] = rest?.leftActions || [];
    // if (plugin && plugin.action !== plugins[0].action) {
    //   leftActions = leftActions?.concat([
    //     {
    //       icon: plugins[0].icon,
    //       title: 'Back to ' + plugins[0].name,
    //       onClick: () => {
    //         onSend('text', '/');
    //         resetList([]);
    //       },
    //     }
    //   ]) || [];
    // }

    if (platform == 'google') {
      leftActions = leftActions.concat([
        {
          title: 'Attach Google Drive file',
          children: (
            <GoogleDrive onSelect={onFileSelect} />
          )
        }
      ]);
    }

    return leftActions;
  }, [plugin, rest.leftActions]);

  const rightActions: IconButtonProps[] = useMemo(() => {
    const actions: IconButtonProps[] = rest?.rightActions || [];

    if (!hideNewChat) {
    }
    return actions;
  }, [mute, plugin, rest?.rightActions]);

  useEffect(() => {
    // if (colAgents) {
    //   ...
    // }
  }, [plugins, colAgents]);
  // useEffect(() => {
  //   if (docType === 'chat' || docType == 'side') {
  //     return;
  //   }
  //   const plgs = plugins
  //     .filter(p => p.action == plugins[0].action || p.isCustom)
  //     .map((item) => {
  //       return {
  //         type: `@${item.action}`,
  //         title: item.action,
  //         icon: item.icon,
  //       };
  //     });
  //   setToolbars(plgs.concat([{ type: '$add$', title: 'Create', icon: Plus }]))
  // }, [plugins])
  return (
    <div className='pt-1 dark:bg-card'>
      <div className='px-1 relative'>
        <QuickReply items={replies} quickReply={onQuickReply} />
      </div>
      <div ref={inputPanelRef} className='p-1 pt-0 relative dark:bg-card'>
        <Commands
          input={text}
          suppressAgentMention={suppressAgentMention}
          className="absolute left-0 right-0"
          style={{
            bottom: '100%',
          }}
        />
        <Composer
          ref={inputRef}
          {...rest}
          fileConfig={plugin?.fileConfig}
          text={text}
          placeholder={
            isSubSessionView
              ? t('common.sub_session_continue_hint', 'Continue the sub-agent conversation…')
              : placeholder
          }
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
          files={fileList}
          onFilesChange={onFilesChange}
          isStopping={typing || status !== 'done'}
          onStop={onStop}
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
