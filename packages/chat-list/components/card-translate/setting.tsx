import React, { useState } from "react";
import {
  Card,
  CardContent,
  CardTitle,
  CardActions,
  RadioGroup,
} from "@chatui/core";
import Button from "../button";
import LanguageList from "chat-list/components/language-list";
import { toast } from "@chatui/core";
import useLocalStore from "chat-list/hook/useLocalStore";
import {
  SHEET_CHAT_FROM_LANG,
  SHEET_CHAT_TO_LANG,
  SHEET_CHAT_TRANSLATE_ENGINE,
  SHEET_CHAT_TRANSLATE_MODE,
  SHEET_CHAT_TRANSLATE_STYLE,
} from "chat-list/config/translate";
import TransStyleList from "../trans-style-list";

import Icon from "../icon";
import { ILangItem } from "types/translate";
import { ArrowUpDown } from "lucide-react";



export interface ICardSettingProps {
  title: string;
  onChange: (result: {
    source: ILangItem;
    target: ILangItem;
    engine: "google" | "gpt3.5";
    mode: "overwrite" | "new-sheet";
    style: string;
  }) => void;
}
const engineOptions = [
  { label: "Google", value: "google" },
  { label: "GPT 3.5", value: "gpt3.5" },
];

const transModeOptions = [
  { label: "Overwrite", value: "overwrite" },
  { label: "New Sheet", value: "new-sheet" },
];

export default React.memo(function CardTranslateSetting(props: ICardSettingProps) {
  const { title, onChange } = props;
  const { value: source, setValue: setSource } =
    useLocalStore(SHEET_CHAT_FROM_LANG);
  const { value: target, setValue: setTarget } =
    useLocalStore(SHEET_CHAT_TO_LANG);

  const { value: engine, setValue: setEngine } = useLocalStore(
    SHEET_CHAT_TRANSLATE_ENGINE,
    "google"
  );

  const { value: mode, setValue: setMode } = useLocalStore(
    SHEET_CHAT_TRANSLATE_MODE,
    "overwrite"
  );

  const { value: style, setValue: setStyle } = useLocalStore(
    SHEET_CHAT_TRANSLATE_STYLE,
    "Formal"
  );

  const onTranslateSet = async () => {
    if (!target) {
      toast.fail("Please select target language");
      return;
    }

    if (onChange) {
      await onChange({
        source,
        target,
        engine,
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
  const onEngineChanage = (val: string) => {
    setEngine(val);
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
    <Card size="xl" className=" w-card">
      <CardTitle>{title || ""}</CardTitle>
      <CardContent className=" w-card flex flex-col  justify-center">
        <div>
          <h3 className="label">From Language:</h3>
          <LanguageList
            value={source?.value}
            placeholder="Auto"
            onChange={onSelectSource}
          />
          <div className=" relative flex justify-center  mt-1 mb-1">
            {/* <Icon
              className=" absolute cursor-pointer top-1 right-0"
              style={{
                height: 20,
                width: 20,
              }}
              name="arrow_up_down"
              onClick={onExchange}
            /> */}
            <ArrowUpDown className=" absolute cursor-pointer top-1 right-0" onClick={onExchange} />
          </div>
          <h3 className="label">To Language:</h3>
          <LanguageList value={target?.value} onChange={onSelectTarget} />
          <h3 className="label">Translate Engine:</h3>
          <RadioGroup
            value={engine}
            options={engineOptions}
            onChange={onEngineChanage}
          />
          <h3 className="label">Operation Mode:</h3>
          <RadioGroup
            value={mode}
            options={transModeOptions}
            onChange={onModeChanage}
          />
          <h3 className="label">Translation Style:</h3>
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
});
