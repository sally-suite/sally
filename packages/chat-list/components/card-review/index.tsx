/* eslint-disable react/no-children-prop */
import React from 'react';
import {
  Card,
  CardContent,
  // RadioGroup,
} from "chat-list/components/ui/card";
import Markdown from 'chat-list/components/markdown'

export default React.memo(function CardReview(
  props: {
    text: string;
    onApply: () => void;
    onDismiss: () => void;
  }
) {
  const { anchor, text, onApply, onDismiss } = props;

  return (
    <Card className="w-card">
      <CardContent className=" flex flex-col justify-center overflow-hidden">
        <Markdown docType='doc'>
          {text}
        </Markdown>
      </CardContent>
    </Card>
  );
});
