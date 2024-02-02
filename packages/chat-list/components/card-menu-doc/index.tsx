import React, { useContext } from "react";
import {
  Card,
  CardContent,
  CardTitle,
  CardActions,
  // RadioGroup,
} from "chat-list/components/ui/card";
import { ChatContext } from "chat-list/store/chatContext";
import { IChatPlugin } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";

interface ICardMenuProps { }

export default function CardCreate(props: ICardMenuProps) {
  const { plugins, sendMsg } = useContext(ChatContext);

  const onCommand = (item: IChatPlugin) => {
    sendMsg(buildChatMessage(item.action, 'text', 'user'));
  };
  return (
    <Card className=" w-card">
      <CardTitle>Start</CardTitle>
      <CardContent>
        <div className="markdown">
          <p>Hello, My name is Sally, I can help to do follow tasks:</p>
          <ol>
            {plugins.filter(p => p.action !== '/').map((item: IChatPlugin) => {
              return (
                <li key={item.name}>
                  {item.name} (
                  <a href="#" onClick={onCommand.bind(this, item)}>
                    {item.action}
                  </a>
                  )
                </li>
              );
            })}
            <li>Summarize article</li>
            <li>Improve article quality</li>
          </ol>
          <p>You can enter commands to explore my abilities.</p>
          <p>Or ask me to how use them ,I will introduce it for you.</p>
        </div>
      </CardContent>
    </Card>
  );
}
