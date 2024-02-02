import React from 'react';
import toast from "chat-list/components/ui/use-toast";
import Setting, { ILangItem } from './setting';
import useChatState from 'chat-list/hook/useChatState';
import { translateDocByGoogle, translateDocByGpt } from 'chat-list/service/doc';

interface ICardTranslateDocProps {
  onTranslate: (text: string) => void;
}

export default React.memo(function CardTranslate({ onTranslate }: ICardTranslateDocProps) {
  const chatState = useChatState();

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
    if (chatState.platform == 'google' && (!engine || engine === 'google')) {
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
