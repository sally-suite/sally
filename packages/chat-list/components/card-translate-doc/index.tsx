import React, { useRef } from 'react';
import toast from "chat-list/components/ui/use-toast";
import Setting, { ILangItem } from './setting';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { buildTransLateDocMessages } from 'chat-list/service/doc';
import docApi from '@api/doc';
import { IMessageBody } from 'chat-list/types/chat';


export default React.memo(function CardTranslate() {
  const plugin = useAgentStore((s) => s.plugin);
  const resetList = useSessionStore((s) => s.resetList);
  const chat = chatActions.chat;
  const platform = chatActions.platform;
  const showMessage = chatActions.showMessage;
  const setTyping = chatActions.setTyping;
  async function translateDocByGpt(sourceLanguage: string, targetLanguage: string, mode: string, style: string) {
    let text = await docApi.getSelectedText();
    if (!text) {
      text = await docApi.getDocumentContent();
    }
    const messages = buildTransLateDocMessages(
      text,
      sourceLanguage,
      targetLanguage,
      style
    ) as IMessageBody[];

    resetList([]);
    plugin.memory.push({
      role: 'user',
      content: `help me translate follow text to ${targetLanguage}\n\n${text}`
    })
    const msg = showMessage('', 'assistant');
    const result = await chat({
      messages,
      temperature: 0.7,
      stream: true,
    }, (done, result, stop) => {
      if (!result.content) {
        return;
      }
      msg.update(result.content);
      if (done) {
        msg.update(result.content);
        plugin.memory.push({
          role: 'assistant',
          content: result.content
        })
      }
    });

    return result.content;
  }

  const onTransSet = async ({
    target,
    mode,
    style,
  }: {
    target: ILangItem;
    mode: 'overwrite' | 'new-sheet';
    style: string;
  }) => {
    if (!target) {
      toast.fail('Please select target language');
      return;
    }
    await translateDocByGpt(
      '',
      target.text,
      mode,
      style
    );
  };
  return (
    <Setting
      title="Translate Doc"
      description=""
      onChange={onTransSet}
    />
  );
});
