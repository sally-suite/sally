import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import introduce from './prompts/introduce.md'
import { buildExtractMessage, buildFormatPrompt } from './util';
import { IMessageBody } from 'chat-list/types/chat';
import { Table } from 'lucide-react'
export class Format extends ChatPluginBase implements IChatPlugin {
  name = 'Format';
  icon = Table;
  model = async () => {
    const prompt = await buildFormatPrompt();
    return {
      temperature: 0.5,
      prompt: prompt,
    };
  };
  action = 'format';
  description = 'Convert messy data into organized tables and add it to Sheets.';
  introduce = introduce;
  fileConfig = {
    accept: {
      text: true,
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  quickReplies = (input: string) => {
    return []
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    return;
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return;
  };
  onReceive = async (message: IChatMessage) => {
    try {
      const messages = (await buildExtractMessage(
        message.content as string
      )) as IMessageBody[];
      const { content } = await this.context.chat({ messages, temperature: 0 });
      // this.context.appendMsg(this.buildChatMessage(content));
      this.sendTaskSuccessMsg(content, message.from);
      return;
    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from);
    } finally {
      this.context.setTyping(false);
    }
  };
}

export default new Format();
