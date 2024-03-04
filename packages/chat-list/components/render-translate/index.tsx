import React from 'react';
import toast from "chat-list/components/ui/use-toast";
import Setting from './setting';
import {
  translateSheetByGpt,
  translateSheetByGoogle,
} from 'chat-list/service/translate';
import useChatState from 'chat-list/hook/useChatState';
import { ILangItem } from 'chat-list/types/translate';
export default React.memo(function CardTranslate() {
  const chatState = useChatState();
  const onTransSet = async ({
    source,
    target,
    engine,
    mode,
    style,
    batch
  }: {
    source: ILangItem;
    target: ILangItem;
    engine: 'google' | 'gpt';
    mode: 'overwrite' | 'new-sheet';
    style: string;
    batch: number;
  }) => {
    if (!target) {
      toast.fail('Please select target language');
      return;
    }
    if (chatState.platform == 'google' && (!engine || engine === 'google')) {
      await translateSheetByGoogle(source?.value || '', target.value, mode);
    } else {
      await translateSheetByGpt(source?.value || '', target.value, mode, style, '', batch);
    }
  };
  return <Setting title="Translate Sheet" onChange={onTransSet} />;
});
