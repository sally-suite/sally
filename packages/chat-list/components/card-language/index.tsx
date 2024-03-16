import React from "react";
import {
  Card,
  CardContent,
  CardTitle,
  CardActions,
  // RadioGroup,
} from "chat-list/components/ui/card";
import Button from "../button";
import LanguageList from "chat-list/components/language-list";
import toast from "chat-list/components/ui/use-toast";
import useLocalStore from "chat-list/hook/useLocalStore";
import langs from 'chat-list/data/tesseract/language'
import {
  SHEET_CHAT_IMAGET_TO_TEXT_LANG
} from "chat-list/config/translate";

// import Icon from "../icon";
import { ILangItem } from "chat-list/types/translate";

export interface ICardLanguageProps {
  title: string;
  onChange: (result: {
    target: ILangItem;
  }) => void;
}

export default React.memo(function CardTranslateSetting(props: ICardLanguageProps) {
  const { title, onChange } = props;

  const { value: target, setValue: setTarget } =
    useLocalStore(SHEET_CHAT_IMAGET_TO_TEXT_LANG);

  const onSelectTarget = (value: string, text: string) => {
    setTarget({ value, text });
  };

  const onTranslateSet = async () => {
    if (!target) {
      toast.fail("Please select target language");
      return;
    }

    if (onChange) {
      await onChange({
        target,
      });
    }
  };

  return (
    <Card className=" w-card">
      <CardTitle>{title || ""}</CardTitle>
      <CardContent className=" w-card flex flex-col  justify-center">
        <div>
          <p>
            Please select the language you want to recognize.
          </p>
          <h3 className="input-label">Language:</h3>
          <LanguageList
            languages={langs}
            value={target?.value}
            placeholder="Auto"
            onChange={onSelectTarget}
          />
        </div>
      </CardContent>
      <CardActions>
        <Button
          action="language-set"
          color="primary"
          onClick={onTranslateSet}
        >
          Ok
        </Button>
      </CardActions>
    </Card>
  );
});
