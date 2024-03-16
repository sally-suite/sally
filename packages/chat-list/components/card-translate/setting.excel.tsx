import React, { useState } from 'react';
import {
  Card,
  CardContent,
  CardTitle,
  CardActions,
  // RadioGroup,
} from "chat-list/components/ui/card";
import Button from '../button';
import LanguageList from 'chat-list/components/language-list';
import toast from "chat-list/components/ui/use-toast";
import useLocalStore from 'chat-list/hook/useLocalStore';
import {
  SHEET_CHAT_FROM_LANG,
  SHEET_CHAT_TO_LANG,
  // SHEET_CHAT_TRANSLATE_ENGINE,
  SHEET_CHAT_TRANSLATE_MODE,
  SHEET_CHAT_TRANSLATE_STYLE,
} from 'chat-list/config/translate';
import TransStyleList from '../trans-style-list';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { ArrowUpDown } from 'lucide-react';

export type ILangItem = {
  value: string;
  text: string;
};

export interface ICardSettingProps {
  title: string;
  onChange: (result: {
    source: ILangItem;
    target: ILangItem;
    engine: 'google' | 'gpt';
    mode: 'overwrite' | 'new-sheet';
    style: string;
  }) => void;
}

const transModeOptions = [
  { label: 'Overwrite', value: 'overwrite' },
  { label: 'New Sheet', value: 'new-sheet' },
];

export default function CardTranslateSetting(props: ICardSettingProps) {
  const { title, onChange } = props;
  const { value: source, setValue: setSource } =
    useLocalStore(SHEET_CHAT_FROM_LANG);
  const { value: target, setValue: setTarget } =
    useLocalStore(SHEET_CHAT_TO_LANG);

  const { value: mode, setValue: setMode } = useLocalStore(
    SHEET_CHAT_TRANSLATE_MODE,
    'overwrite'
  );

  const { value: style, setValue: setStyle } = useLocalStore(
    SHEET_CHAT_TRANSLATE_STYLE,
    'Formal'
  );

  const onTranslateSet = async () => {
    if (!target) {
      toast.fail('Please select target language');
      return;
    }

    if (onChange) {
      await onChange({
        source,
        target,
        engine: 'gpt',
        mode,
        style,
      });
    }
  };
  const onSelectSource = (value: string, text: string) => {
    setSource({ value, text });
  };
  const onSelectTarget = (value: string, text: string) => {
    setTarget({ value, text });
  };
  const onSelectStyle = (value: string, text: string) => {
    setStyle({ value, text });
  };

  const onModeChanage = (val: string) => {
    setMode(val);
  };
  const onExchange = () => {
    const from = source;
    setSource(target);
    setTarget(from);
  };
  return (
    <Card className=" w-card">
      <CardTitle>{title || ''}</CardTitle>
      <CardContent className=" w-card flex flex-col  justify-center">
        <div>
          <h3 className="input-label">From Language:</h3>
          <LanguageList
            value={source?.value}
            placeholder="Auto"
            onChange={onSelectSource}
          />
          <div className=" relative flex justify-center  mt-1 mb-1">
            <ArrowUpDown className=" absolute cursor-pointer top-1 right-0" onClick={onExchange} />

          </div>
          <h3 className="input-label">To Language:</h3>
          <LanguageList value={target?.value} onChange={onSelectTarget} />
          <h3 className="input-label">Operation Mode:</h3>
          <Select className=" h-8"
            value={mode}
            onValueChange={onModeChanage}
          >
            <SelectTrigger className="h-8 w-full">
              <SelectValue placeholder="" />
            </SelectTrigger>
            <SelectContent>
              {
                transModeOptions.map((opt) => {
                  return (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  )
                })
              }
            </SelectContent>
          </Select>
          <h3 className="input-label">Tone:</h3>
          <TransStyleList value={style?.value} onChange={onSelectStyle} />
        </div>
      </CardContent>
      <CardActions>
        <Button
          action="translate-text"
          color="primary"
          onClick={onTranslateSet}
        >
          Ok
        </Button>
      </CardActions>
    </Card>
  );
}
