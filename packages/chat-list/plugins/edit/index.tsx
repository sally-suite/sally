import { QuickReplyItemProps, toast } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import { extractJsonDataFromMd } from './util';
import introduce from './prompts/introduce.md';
import sheetApi from '@api/sheet';
export class EditSheet extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'edit-sheet';
  icon = 'editor';
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'edit';
  description = 'Help you to edit Sheet.';
  placeholder = 'Add $ to the second column.';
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
        return this.buildChatMessage(`I'm sorry, I can't deal with your request.`);
      }

      await sheetApi.setValues(data);
      return this.buildChatMessage(`Update successfully!`);
    } catch (err) {
      return this.buildChatMessage('Sorry, update failed.');
    }
  };
  onSend = (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    try {
      // await sheetApi.editSheetByGpt(message.content);
      this.sendMsg(this.buildChatMessage('Update successfully!'));
    } catch (err) {
      const msg = this.buildChatMessage(
        `I'm sorry, I can't deal with your request.`
      );
      this.sendMsg(msg);
    }

    return;
  };
}

export default new EditSheet();
