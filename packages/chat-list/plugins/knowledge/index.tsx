import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin, IModelConfig } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { template } from 'chat-list/utils';
import { getSheetDataInMarkdown } from 'chat-list/service/sheet';
import { buildChatMessages } from 'chat-list/service/chat';
import { MessagesSquare } from 'lucide-react';
import { getValues } from 'chat-list/service/sheet';
import chatAssistPrompt from './prompt/chat-assist.md';
import chatUserPrompt from './prompt/chat-user.md';
import instruction from './prompt/instruction.md';
import ChatSheetRender from 'chat-list/components/render-chatsheet'
import React from 'react';
import toast from 'chat-list/components/ui/use-toast';
import { searchIndex } from 'chat-list/utils/vertor';
import gptApi from '@api/gpt';
import { chat } from 'chat-list/service/message';
import VectorCard from 'chat-list/components/card-vector';

export class ChatSheet extends ChatPluginBase implements IChatPlugin {
  name = 'Knowledge Q&A';
  icon = MessagesSquare;
  action = 'knowledge';
  shortDescription = "Use your pdf/word/text or sheet as a knowledge base!.";
  description = instruction;
  placeholder = 'Input your question';
  instruction = instruction;
  introduce =
    'Hi! You can chat with this Sheet, first of all can you briefly introduce this Sheet?';
  quickReplies = (input: string) => {
    // return searchTemplate(input) as QuickReplyItem[];
    return [] as QuickReplyItem[];
  };
  onQuickReply = (item: QuickReplyItem) => {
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
  injectContext = async () => {
    const values = await getValues();
    const tableData = getSheetDataInMarkdown(values);
    const msg = template(chatUserPrompt, {
      table: tableData,
    });
    return msg;
  };
  onReceive = async (message: IChatMessage) => {
    // const titles = ['chunk', 'vector'];
    const values = await getValues();
    if (values.length <= 1 || !values[0].includes('vector')) {
      return this.buildChatMessage(<VectorCard />, 'card', message.from.name, 'assistant', 'No vector information is found in the current sheet, you can either upload a file, or select the key columns to build the vector.')
    }
    const titles = values[0];
    const tarVertor = await gptApi.embeddings({
      model: 'text-embedding-ada-002',
      input: message.content
    });
    const vectorIndex = titles.indexOf('vector');
    const rows = values.slice(1);
    const indexs = searchIndex(tarVertor, rows.map(v => JSON.parse(v[vectorIndex])));
    const contents = indexs.map(i => rows[i][0]);
    const contenStr = contents.join('\n');
    const content = `You need answer user's quesiton base on reference content.\n[reference]\n${contenStr}\nuser's quesiton :${message.content}`
    const reuslt = await chat({
      model: 'gpt-3.5-turbo',
      messages: [{
        role: 'system',
        content
      }]
    });
    const response = `${reuslt.content}\n\nReference:${indexs.map(i => `[${i + 2}]`).join(',')}`
    return this.buildChatMessage(response, 'text', message.from.name, 'assistant')
  };
  render = () => {
    return <ChatSheetRender />
  }
}

export default new ChatSheet();
