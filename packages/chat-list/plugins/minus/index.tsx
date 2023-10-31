import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
// import introduce from './prompts/introduce.md';
import { buildFunctionMessage } from './util';
import { shortTermMemory } from 'chat-list/utils/chat'
import { Minus } from 'lucide-react';
import React from 'react';
export class EditFunction extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Minus';
  icon = <Minus />;
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'minus';
  description = 'subtract two numbers.';
  placeholder = 'input numbers';
  introduce = 'Helps you calculate the result of subtracting two numbers.';
  onSend = (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    console.log(message)
    const { from } = message;
    const { messages, functions } = buildFunctionMessage(message.content as string);
    // const msgs = this.context.messages.filter(p => p.type === 'text').map(p => {
    //   return {
    //     role: p.role,
    //     content: p.content
    //   }
    // })
    // console.log(this.shortTermMemory)
    const result = await this.context.chat({
      messages: shortTermMemory.list().concat(messages),
      functions,
    })
    const { function_call, content } = result;
    if (function_call && function_call.name) {
      console.log(function_call)
      const args = JSON.parse(function_call.arguments);
      const { a, b } = args;

      const sum = Number(a) - Number(b);

      // this.sendMsg(this.buildChatMessage(sum, 'text', from?.name));
      this.sendTaskSuccessMsg(sum + '', from)

    }
    return;
  };
}

export default new EditFunction();
