import React from 'react';
import { QuickReplyItemProps, toast } from '@chatui/core';
import { IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { ChatState } from 'chat-list/store/chatContext';
import {
  buildDataModeMessages,
  buildFunctionModeMessages,
  checkUserMode,
} from './util';
import { buildChatMessage } from 'chat-list/utils/chat';
import sheetApi from '@api/sheet';
import CardSelectRange from 'chat-list/components/card-select-range';
import CardUpdateConfirm from 'chat-list/components/card-update-confirm';
import CardCodeEdit from 'chat-list/components/card-code-edit';
import { IMessageBody } from 'chat-list/types/chat';
import {
  extractCodeFromMd,
  extractJsonDataFromMd,
  sleep,
} from 'chat-list/utils';
import { ModeType } from 'chat-list/types/edit';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import FormatCreate from 'chat-list/components/card-format';

// import returnFuncion from './prompts/return.md';

const mode = getLocalStore('sheet-chat-edit-mode') || 'auto';

export class EditSheet implements IChatPlugin {
  context: ChatState;
  name = 'edit-sheet';
  icon = 'editor';
  selectedRange = '';
  mode: 'data' | 'function' | 'auto' = mode || 'auto';
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  action = '/edit';
  description = 'Help you to edit sheet data or format sheet.';
  placeholder = 'Add $ to the second column.';
  introduce = () => {
    return (
      <CardSelectRange
        mode={this.mode}
        onModeChange={(mode) => {
          this.mode = mode;
          setLocalStore('sheet-chat-edit-mode', mode);
        }}
        onRangeChange={(range) => {
          this.selectedRange = range;
          this.askRequirements();
        }}
      />
    );
  };
  reset = () => {
    this.selectedRange = '';
    this.context.appendMsg(
      buildChatMessage(this.introduce(), 'card', 'assistant')
    );
  };
  askRequirements = async () => {
    this.context.setTyping(true);
    await sleep();
    const msg = buildChatMessage(
      'Could you please provide me with the specific requirements for editing the data?',
      'text',
      'assistant'
    );
    this.context.appendMsg(msg);
    this.context.setTyping(false);
  };
  quickReplies = (input: string) => {
    return [
      {
        action: '/edit',
        name: 'Rotate',
        code: 'rotate-table',
        icon: 'cancel',
      },
      {
        action: '/edit',
        name: 'Format',
        code: 'format-table',
        icon: 'plume',
      },
      {
        action: '/edit',
        name: 'Reselect',
        code: 'reselect-range',
        icon: 'refresh',
      },
    ];
  };
  onQuickReply = async (item: QuickReplyItemProps) => {
    if (item.code === 'rotate-table') {
      toast.loading('Wait a moment...');
      await sheetApi.transposeTable();
      toast.success('Success');
    } else if (item.code === 'format-table') {
      this.context.appendMsg?.({
        _id: Date.now(),
        type: 'card',
        content: <FormatCreate />,
        position: 'left',
      });
    } else if (item.code === 'reselect-range') {
      this.reset();
    }
  };
  transferForData = async (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    const content = input.content;
    try {
      const data = extractJsonDataFromMd(content);
      let value = data;
      if (!Array.isArray(data)) {
        if (Array.isArray(data.data)) {
          value = data.data;
        }
      }
      if (value) {
        return buildChatMessage(
          <CardUpdateConfirm
            data={value}
            onUpdate={() => {
              this.context.appendMsg(buildChatMessage(`Update successfully!`));
              this.reset();
            }}
            onCancel={() => {
              this.reset();
            }}
          />,
          'card',
          'assistant'
        );
      }
      return buildChatMessage(content);
    } catch (err) {
      return buildChatMessage(content);
    }
  };
  transferForFunction = async (input: IChatMessage) => {
    // GPT发送的消息，拦截，自定义一些操作
    const content = input.content;
    try {
      const jsCode = extractCodeFromMd(content);
      if (jsCode) {
        const sourceData = await sheetApi.getValues();
        return buildChatMessage(
          <CardCodeEdit
            data={sourceData}
            code={jsCode}
            onUpdate={() => {
              this.context.appendMsg(buildChatMessage(`Update successfully!`));
              this.reset();
            }}
            onCancel={() => {
              this.reset();
            }}
            onError={(err) => {
              this.context.appendMsg(
                buildChatMessage(
                  `Sorry, there are some errors when excute function. \`${err.message}\``
                )
              );
              this.context.appendMsg(buildChatMessage(content));
            }}
          />,
          'card',
          'assistant'
        );
      }

      return buildChatMessage(content);
    } catch (err) {
      return buildChatMessage(content);
    }
  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  handleData = async (message: any) => {
    this.context.setTyping(true);
    const messages = (await buildDataModeMessages(
      message.content
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0 });
    // const text = returnCode;
    // You can use this function to sort the data by the second column. The  returned.`;
    const newMsg = await this.transferForData(buildChatMessage(content));
    this.context.appendMsg(newMsg);
    this.context.setTyping(false);
  };
  handleFunction = async (message: any) => {
    this.context.setTyping(true);
    const messages = (await buildFunctionModeMessages(
      message.content
    )) as IMessageBody[];
    const { content } = await this.context.chat({ messages, temperature: 0 });
    // const text = returnFuncion;
    const newMsg = await this.transferForFunction(buildChatMessage(content));
    this.context.appendMsg(newMsg);
    this.context.setTyping(false);
  };
  handleByMode = async (mode: ModeType, message: IChatMessage) => {
    if (mode === 'data') {
      await this.handleData(message);
    } else {
      await this.handleFunction(message);
    }
  };
  onReceive = async (message: IChatMessage) => {
    let mode: ModeType | '' = this.mode;
    if (this.mode === 'auto') {
      mode = await checkUserMode(this.context.chat, message.content);
      if (!mode) {
        mode = 'data';
      }
    }
    await this.handleByMode(mode, message);
    return;
  };
}

export default new EditSheet();
