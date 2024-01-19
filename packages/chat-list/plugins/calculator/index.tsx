import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { Calculator } from 'lucide-react';
import instruction from './prompts/instruction.md'
import { tools } from 'chat-list/tools/sheet/calculator'
import { getSheetInfo } from 'chat-list/service/sheet';
import description from './prompts/description.md'

// import returnFuncion from './prompts/return.md';

// const mode = getLocalStore('sheet-chat-edit-mode') || 'auto';

export class EditSheet extends ChatPluginBase implements IChatPlugin {
  name = 'Calculator';
  icon = Calculator;
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'calculator';
  shortDescription = 'Calculations based on current spreadsheets, or on exact conditions.';
  description = description;
  instruction = instruction;
  placeholder = 'Input your data calculation needs.';
  fromLeader = false;
  introduce = 'Hi, I am the calculator. I can help you with data calculation based on your dataset.';
  quickReplies = (input: string) => {
    return [];
  };
  onQuickReply = async (item: QuickReplyItemProps) => {
    return [];
  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  tools = tools;
  injectContext = async () => {
    return await getSheetInfo();
  }
}

export default new EditSheet();
