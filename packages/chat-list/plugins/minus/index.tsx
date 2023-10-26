import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import introduce from './prompts/introduce.md';

export class EditFunction extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Minus';
  icon = 'dash-circle-fill';
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'minus';
  description = 'Sum the input parameters';
  placeholder = 'input numbers';
  introduce = introduce;
  onSend = (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    const { content, from } = message;
    const nums = (content as string).split(',').map(Number);
    const result = nums.reduce((a, b) => a - b);
    this.sendMsg(this.buildChatMessage(result, 'text', from.name));
    return;
  };
}

export default new EditFunction();
