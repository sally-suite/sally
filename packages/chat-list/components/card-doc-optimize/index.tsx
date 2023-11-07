import React, { useContext } from 'react';
import docApi from '@api/doc';
import CardPrompt from '../card-prompt';
import { IModelOption } from 'chat-list/types/chat';
import { ChatContext } from 'chat-list/store/chatContext';
import { convertMessages } from 'chat-list/utils';
import { chatWithPrompt } from 'chat-list/service/doc';
import prompt from './prompt/v1.md';

interface ICardDocOptimizeProps {
  onMessage: (message: string) => void;
}

export default React.memo(function CardArticleQuality(props: ICardDocOptimizeProps) {
  const { onMessage } = props;
  const chatState = useContext(ChatContext);
  const onOptoinSubmit = async (option: IModelOption) => {
    const messages = convertMessages(chatState.messages);
    const result = await chatWithPrompt(messages, option);
    onMessage(result);
  };
  return (
    <CardPrompt
      title="Optimize"
      storeKey="doc-chat-qptimize"
      defaultOption={{
        prompt: prompt,
        temperature: 0.7,
      }}
      onSubmit={onOptoinSubmit}
    />
  );
});
