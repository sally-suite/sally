import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin, ITool } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import sheetApi from '@api/sheet';
import { Filter } from 'lucide-react';
import instruction from './prompts/instruction.md'
import description from './prompts/description.md'

import { tools } from 'chat-list/tools/sheet/filter'
import { getSheetInfo } from 'chat-list/service/sheet';
export class EditSheet extends ChatPluginBase implements IChatPlugin {
  name = 'Filter';
  icon = Filter;
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'filter';
  shortDescription = "Filter the current dataset by condition and highlight them.";
  description = description;
  instruction = instruction;
  placeholder = 'Filter data by conditions in sheet name or current sheet';
  fromLeader = false;
  introduce = `Hi, I can help you filter the current dataset by condition and highlight them, or Clean up filtered results and highlighting.`;
  quickReplies = (input: string) => {
    return [
      {
        name: 'Clean',
        code: 'clean-filter',
      }
    ];
  };
  onQuickReply = async (item: QuickReplyItemProps): Promise<any> => {
    if (item.code === 'clean-filter') {
      await sheetApi.clearHighlightRows();
    }
    return [];
  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  injectContext = async () => {
    return await getSheetInfo()
  }
  tools: ITool[] = tools;
  // onReceive = async (message: IChatMessage) => {
  //   const { setTyping } = this.context;
  //   setTyping(true)
  //   this.sampleData = await getValues(3);

  //   const rows = await this.getSheetDataByFunctionMode(message.content, this.sampleData);
  //   if (rows.length <= 0) {
  //     return this.buildChatMessage(`Filter result is empty.`, 'text', message.from.name);
  //   }
  //   const color = this.getColor();
  //   await this.hightlightRowsByColor(rows, color);
  //   const result = await this.buildMarkdownTable(rows, this.sampleData);
  //   // this.sendTaskSuccessMsg(result, message.from);
  //   this.showFilterCard(rows, color);
  //   setTyping(false);
  //   return this.buildChatMessage(result, 'text', message.from.name);
  // };
}

export default new EditSheet();
