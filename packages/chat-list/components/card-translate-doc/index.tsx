import React from 'react';
import toast from "chat-list/components/ui/use-toast";
import Setting, { ILangItem } from './setting';
import useChatState from 'chat-list/hook/useChatState';
import { buildTransLateDocMessages, translateDocByGoogle } from 'chat-list/service/doc';
import docApi from '@api/doc'
import { IMessageBody } from 'chat-list/types/chat';

interface ICardTranslateDocProps {
  onTranslate: (text: string) => void;
}

export default React.memo(function CardTranslate({ onTranslate }: ICardTranslateDocProps) {
  const { chat, platform } = useChatState();
  async function translateDocByGpt(sourceLanguage: string, targetLanguage: string, mode: string, style: string) {
    const text = await docApi.getSelectedText();

    const messages = buildTransLateDocMessages(
      text,
      sourceLanguage,
      targetLanguage,
      style
    ) as IMessageBody[];

    const result = await chat({
      messages,
      temperature: 0,
    });

    return result.content;
  }

  const onTransSet = async ({
    source,
    target,
    engine,
    mode,
    style,
  }: {
    source: ILangItem;
    target: ILangItem;
    engine: 'google' | 'gpt';
    mode: 'overwrite' | 'new-sheet';
    style: string;
  }) => {
    if (!target) {
      toast.fail('Please select target language');
      return;
    }
    let result = '';
    if (platform == 'google' && (!engine || engine === 'google')) {
      result = await translateDocByGoogle(source?.value || '', target.value);
    } else {
      result = await translateDocByGpt(
        source?.value || '',
        target.value,
        mode,
        style
      );
    }
    if (result) {
      onTranslate?.(result);
    }
  };
  return (
    <Setting
      title="Translate Doc"
      description={
        <span className="markdown">
          Translate <code>selected text</code> or <code>entire documents</code>{' '}
        </span>
      }
      onChange={onTransSet}
    />
  );
});
