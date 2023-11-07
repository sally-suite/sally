import React, { useContext } from 'react';
import CardPrompt from '../card-prompt';
import { IModelOption } from 'chat-list/types/chat';
import { ChatContext } from 'chat-list/store/chatContext';
import { convertMessages } from 'chat-list/utils';
import { chatWithPrompt } from 'chat-list/service/doc';
import prompt from './prompt/v1.md';
interface ICardSummarizeProps {
  onMessage: (message: string) => void;
}

export default React.memo(function CardSummarize(props: ICardSummarizeProps) {
  const { onMessage } = props;
  const chatState = useContext(ChatContext);
  const onOptoinSubmit = async (option: IModelOption) => {
    const messages = convertMessages(chatState.messages);
    const result = await chatWithPrompt(messages, option);

    onMessage(result);
  };
  return (
    <CardPrompt
      title="Summarize"
      storeKey="doc-chat-summarize"
      defaultOption={{
        prompt: prompt,
        temperature: 0.7,
      }}
      onSubmit={onOptoinSubmit}
    />
  );
});
