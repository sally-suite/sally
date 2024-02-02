import React from 'react';
import {
  Card,
  CardContent,
  CardTitle,
  CardActions,
  // RadioGroup,
} from "chat-list/components/ui/card";
import Button from '../button';

interface ICardConfirmProps {
  title?: string;
  content: string;
  onOk: () => void;
  onCancel: () => void;
}


export function CardConfirm(props: ICardConfirmProps) {
  const { title, content, onOk = () => void 0, onCancel = () => void 0 } = props;

  return (
    <Card className=" w-card">
      <CardTitle>{title}</CardTitle>
      <CardContent>
        {content}
      </CardContent>
      <CardActions>
        <Button action="create" className='mx-1' color="primary" onClick={onOk}>
          Ok
        </Button>
        <Button action="create" className='mx-1' color="primary" onClick={onCancel}>
          Cancel
        </Button>
      </CardActions>
    </Card>
  );
}

export default React.memo(CardConfirm);
