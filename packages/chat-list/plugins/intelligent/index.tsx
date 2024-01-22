import React from 'react';
import { QuickReplyItemProps, toast } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import {
  buildDataModeMessages,
  buildFunctionModeMessages,
  buildDataModeSystemMessage,
  buildFunctionModeSystemMessage,
  buildFunctionUpdateMessage
} from './util';
import sheetApi from '@api/sheet';
import CardSelectRange from 'chat-list/components/card-select-range';
import CardUpdateConfirm from 'chat-list/components/card-update-confirm';
import CardCodeEdit from 'chat-list/components/card-code-edit';
import { IMessageBody } from 'chat-list/types/chat';
import {
  arrayToMarkdownTable,
  extractCodeFromMd,
  extractJsonDataFromMd,
  sleep,
} from 'chat-list/utils';
import { ModeType } from 'chat-list/types/edit';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import FormatCreate from 'chat-list/components/card-format';
import { BrainCircuit } from 'lucide-react';
import { getValues } from 'chat-list/service/sheet'
import instruction from './prompts/instruction.md'
// import second from './prompts/introduce.md'
// import returnFuncion from './prompts/return.md';

const mode = getLocalStore('sheet-chat-edit-mode') || 'auto';

export class EditSheet extends ChatPluginBase implements IChatPlugin {
  name = 'Intelligent';
  icon = BrainCircuit;
  selectedRange = '';
  mode: 'data' | 'function' | 'auto' = mode || 'auto';
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = 'intelligent';
  shortDescription = "Do intelligent tasks for editing Google Sheets.";
  instruction = instruction;
  description = instruction;
  placeholder = 'Input you intelligent task here...';
  fromLeader = false;
  introduce = instruction;
  reset = () => {
    this.selectedRange = '';
    this.shortTermMemory = [];
    this.modeCache = '';
    this.currentCode = '';
    this.sendMsg(
      this.buildChatMessage(this.introduce(), 'card')
    );
  };
  askRequirements = async () => {
    this.context.setTyping(true);
    await sleep();
    const msg = this.buildChatMessage(
      'Could you please provide me with the specific requirements for editing the data?',
      'text'
    );
    this.sendMsg(msg);
    this.context.setTyping(false);
  };
  quickReplies = (input: string) => {
    return [
      {
        action: '/edit',
        name: 'Rotate',
        code: 'rotate-table',
      },
      {
        action: '/edit',
        name: 'Format',
        code: 'format-table',
      },
      {
        action: '/edit',
        name: 'Reselect',
        code: 'reselect-range',
      },
    ];
  };
  onQuickReply = async (item: QuickReplyItemProps) => {
    if (item.code === 'rotate-table') {
      toast.loading('Wait a moment...');
      await sheetApi.transposeTable();
      toast.success('Success');
    } else if (item.code === 'format-table') {
      this.sendMsg?.(this.buildChatMessage(<FormatCreate />, 'card'));
    } else if (item.code === 'reselect-range') {
      this.reset();
    }
  };
  getSheetDataByDataMode = async (message: any): Promise<string[][]> => {
    const messages = (await buildDataModeMessages(
      message.content
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0 });
    // const content = input.content;
    const data = extractJsonDataFromMd(content as string);
    let value = data;
    if (!Array.isArray(data)) {
      if (Array.isArray(data.data)) {
        value = data.data;
      }
    }
    return value;
  };
  getSheetDataByFunctionMode = async (message: any): Promise<string[][]> => {
    const messages = (await buildFunctionModeMessages(
      message.content
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0 });
    const jsCode = extractCodeFromMd(content as string);
    const initFunc = (code: string) => {
      const fun = eval(`(function() {${code}; \n return handleSheetData;})`);
      return fun();
    };

    const data = await getValues();
    const fun = initFunc(jsCode);
    const copy = JSON.parse(JSON.stringify(data));
    const result = fun(copy);
    return result;

  };
  transferForData = async (content: string, message: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    try {
      const data = extractJsonDataFromMd(content as string);
      let value = data;
      if (!Array.isArray(data)) {
        if (Array.isArray(data.data)) {
          value = data.data;
        }
      }
      if (Array.isArray(value) && value.length > 0 && Array.isArray(value[0]) && value[0].length > 0) {
        return this.buildChatMessage(
          <CardUpdateConfirm
            data={value}
            onUpdate={() => {
              this.sendMsg(this.buildChatMessage(`Update successfully!`));
              this.reset();
            }}
            onCancel={() => {
              this.reset();
            }}
          />,
          'card',
          message.from.name,
          'assistant',
          arrayToMarkdownTable(value)
        );
      }

      return this.buildChatMessage(content, 'text', message.from.name, 'assistant',);
    } catch (err) {
      return this.buildChatMessage(content, 'text', message.from.name, 'assistant',);
    }
  };

  onSend = (input: IChatMessage) => {
    return input;
  };
  shortTermMemory: IMessageBody[] = [];
  modeCache: ModeType | '';

  currentCode = '';

  onReceive = async (message: IChatMessage) => {
    this.context.setTyping(true);

    const prompt = await buildDataModeSystemMessage();
    const { content } = await this.chat(message.content, prompt);
    const newMsg = await this.transferForData(content, message);
    return newMsg;

  };
}

export default new EditSheet();
