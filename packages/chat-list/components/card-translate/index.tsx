import React from 'react';
import sheetApi from '@api/sheet';
import { toast } from '@chatui/core';
import Setting, { ILangItem } from './setting';

export default function CardTranslate() {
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
    if (!engine || engine === 'google') {
      await sheetApi.translateSheetByGoogle(
        source?.value || '',
        target.value,
        mode
      );
    } else {
      await sheetApi.translateSheetByGpt(
        source?.value || '',
        target.value,
        mode,
        style
      );
    }
  };
  return <Setting title="Translate Sheet" onChange={onTransSet} />;
}
