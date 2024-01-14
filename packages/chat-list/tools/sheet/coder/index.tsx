import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { ITask } from "chat-list/types/task";
import { Code2 } from "lucide-react";
import introduce from './promps/introduce.md'
import systemPrompt from './promps/system.md'
import { buildChatMessage, extractCodeFromMd } from "chat-list/utils";
import CardScript from 'chat-list/components/card-script';
import React from "react";
import instruction from './promps/instruction.md';
import CoderRender from 'chat-list/components/render-coder';
import { chatByPrompt } from "chat-list/service/message";
import { publish, subscribe, unsubscribe } from 'chat-list/msb/public'

/**
 * Code generation and run it in Google Apps Script
 */
export const main = async (input: string) => {
  const { content = '' } = await chatByPrompt(systemPrompt, input);
  const code = extractCodeFromMd(content);


  return new Promise((resole, reject) => {
    if (code) {
      const msg = buildChatMessage(
        <CardScript script={code}
          onComplete={() => {
            resole('Task completed.')
          }}
          onError={(e) => {
            reject(e)
          }}
        />, 'card', 'assistant')
      publish(msg)
    } else {
      resole(content)
    }
  })

}

main.meta = {
  name: 'coder',
  description: instruction,
  parameters: {
    "type": "object",
    "properties": {
      "content": {
        "type": "string",
        "description": `User input message`
      },
    },
    "required": ['content']
  }
}

export default main;
