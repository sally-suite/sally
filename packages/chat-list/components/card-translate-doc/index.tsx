import React from 'react';
import docApi from '@api/doc';
import { toast } from '@chatui/core';
import Setting, { ILangItem } from './setting';

interface ICardTranslateDocProps {
  onTranslate: (text: string) => void;
}

export default function CardTranslate({ onTranslate }: ICardTranslateDocProps) {
  const onTransSet = async ({
    source,
    target,
    engine,
    mode,
    style,
  }: {
    source: ILangItem;
    target: ILangItem;
    engine: 'google' | 'gpt3.5';
    mode: 'overwrite' | 'new-sheet';
    style: string;
  }) => {
    if (!target) {
      toast.fail('Please select target language');
      return;
    }
    let result = '';
    if (!engine || engine === 'google') {
      result = await docApi.translateDocByGoogle(
        source?.value || '',
        target.value,
        mode
      );
    } else {
      result = await docApi.translateDocByGpt(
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
}
