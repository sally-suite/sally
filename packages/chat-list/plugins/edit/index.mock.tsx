import { QuickReplyItemProps, toast } from '@chatui/core';
import { IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import {
  buildEditMessages,
  buildRangeConfirmMessage,
  extractJsonDataFromMd,
} from './util';
import { IMessageBody } from 'chat-list/types/chat';
import { buildChatMessage } from 'chat-list/utils/chat';
import introduce from './prompts/introduce.md';
import sheetApi from '@api/sheet';
export class EditSheet implements IChatPlugin {
  context: ChatState;
  name = 'Edit Sheet';
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = '/edit';
  description = 'Help you to edit Sheet.';
  placeholder = 'Add $ to thr second column.';
  introduce = introduce;
  quickReplies = (input: string) => {
    return [
      {
        action: '/edit',
        name: 'Rotate Tale',
        code: 'rotate-table',
        icon: 'cancel',
      },
    ];
  };
  onQuickReply = async (item: QuickReplyItemProps) => {
    if (item.code === 'rotate-table') {
      toast.loading('Wait a moment...');
      await sheetApi.transposeTable();
      toast.success('Success');
    }
  };
  transfer = async (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    const content = input.content;
    // console.log('input:' + JSON.stringify(content));
    try {
      const data = extractJsonDataFromMd(content);
      // console.log('output:' + JSON.stringify(expression));
      if (!data) {
        return buildChatMessage(`I'm sorry, I can't deal with your request.`);
      }

      await sheetApi.setSheetDataInJson(data);
      return buildChatMessage(`Update successfully!`);
    } catch (err) {
      return buildChatMessage('Sorry, update failed.');
    }
  };
  onSend = (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    return input;
  };
  selectedRange: string;
  onReceive = async (message: IChatMessage) => {
    // 接收到GPT消息，解析消息，给回复
    const range = await sheetApi.getRangeA1Notation();
    if (range === this.selectedRange) {
      this.selectedRange = range;
      const msg = await buildRangeConfirmMessage(range);
      // this.context.setTyping(false);
      this.context.appendMsg(msg);
    }
    this.context.setTyping(true);

    const messages = (await buildEditMessages(
      message.content
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0 });
    const newMsg = await this.transfer(buildChatMessage(content));
    this.context.appendMsg(newMsg);
    this.context.setTyping(false);
    return;
  };
}

export default new EditSheet();
