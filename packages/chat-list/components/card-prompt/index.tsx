import React from "react";
import { Input } from "chat-list/components/ui/input";
import {
  Card,
  CardContent,
  CardTitle,
  CardActions,
  // RadioGroup,
} from "chat-list/components/ui/card";
import Button from "../button";
import useLocalStore from "chat-list/hook/useLocalStore";
import { IModelOption } from "chat-list/types/chat";
import { Textarea } from "../ui/textarea";

export interface ICardPromptProps {
  title: string;
  defaultOption?: IModelOption;
  storeKey: string;
  onSubmit: (option: IModelOption) => void;
}

export default function CardPrompt(props: ICardPromptProps) {
  const {
    title,
    defaultOption = { prompt: 0, temperature: 0.7 },
    storeKey,
    onSubmit,
  } = props;
  const { value: option, setValue: setOption } = useLocalStore(
    storeKey,
    defaultOption
  );

  const onOk = async () => {
    if (onSubmit) {
      await onSubmit(option);
    }
  };
  const onInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setOption({
      ...option,
      prompt: e.target.value,
    });
  };
  const onTempratureChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setOption({
      ...option,
      temperature: e.target.value,
    });
  };
  return (
    <Card className=" w-card">
      <CardTitle>{title || ""}</CardTitle>
      <CardContent className=" w-card flex flex-col  justify-center">
        <div className="markdown">
          <label className="input-label">Prompt:</label>
          <Textarea value={option.prompt} rows={4} onChange={onInputChange} />
          <p>
            <code>text</code> variable represents the selected text or the
            entire article.
          </p>
          <label className="input-label">Temperature:</label>
          <Input
            value={option.temperature}
            type="number"
            onChange={onTempratureChange}
          />
        </div>
      </CardContent>
      <CardActions>
        <Button action="translate-text" color="primary" onClick={onOk}>
          Ok
        </Button>
      </CardActions>
    </Card>
  );
}
