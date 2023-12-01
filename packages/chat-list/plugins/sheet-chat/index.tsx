import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin, IModelConfig } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { template } from 'chat-list/utils';
import { ChatState } from 'chat-list/store/chatContext';
import { getSheetDataInMarkdown } from 'chat-list/service/sheet';
import { buildChatMessages } from 'chat-list/service/chat';
import { MessagesSquare } from 'lucide-react';
import { getValues } from 'chat-list/service/sheet';
import chatAssistPrompt from './prompt/chat-assist.md';
import chatUserPrompt from './prompt/chat-user.md'
export class SheetChat extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Chat with Sheet';
  icon = MessagesSquare;
  modelCache: any = null;
  // model = async (): Promise<IModelConfig> => {
  //   // if (this.modelCache) {
  //   //   return this.modelCache;
  //   // }
  //   const values = await getValues();
  //   const tableData = getSheetDataInMarkdown(values);
  //   const msg = template(prompt, {
  //     table: tableData,
  //   });
  //   this.modelCache = {
  //     temperature: 0,
  //     prompt: msg,
  //   } as IModelConfig;
  //   return this.modelCache;
  // };
  action = 'chatsheet';
  description = "Answer your questions, Gain insight into data.";
  placeholder = 'Input your question';
  introduce =
    'Hi! You can chat with this Sheet, first of all can you briefly introduce this Sheet?';
  quickReplies = (input: string) => {
    // return searchTemplate(input) as QuickReplyItemProps[];
    return [] as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    return;
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  buildAssistPrompt = async () => {
    const values = await getValues();
    const tableData = getSheetDataInMarkdown(values);
    const msg = template(chatAssistPrompt, {
      table: tableData,
    });
    return msg;
  };
  buildUserPrompt = async () => {
    const values = await getValues();
    console.log(values)
    const tableData = getSheetDataInMarkdown(values);
    const msg = template(chatUserPrompt, {
      table: tableData,
    });
    return msg;
  };
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    try {
      if (message.role === 'assistant') {
        const messages = await buildChatMessages(
          [],
          'user',
          message.content as string,
          (await this.buildAssistPrompt())
        );
        const { content } = await this.context.chat({ messages, temperature: 0.5 });
        this.sendTaskSuccessMsg(`${content}`, message.from);
        return;
      }
      const messages = await buildChatMessages(
        this.context.messages,
        'user',
        message.content as string,
        (await this.buildUserPrompt())
      );
      const { content } = await this.context.chat({ messages, temperature: 0.5 });
      const newMsg = this.buildChatMessage(content);
      this.sendMsg(newMsg);
      return message;
    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from)
    } finally {
      this.context.setTyping(false)
    }
  };
}

export default new SheetChat();
