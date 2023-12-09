import React from 'react';
import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import {
  getTemplate,
  search as searchTemplate,
} from 'chat-list/service/templates';
import { IChatMessage } from 'chat-list/types/message';
import prompt from './prompts/prompt-v3.md';
import introduce from './prompts/introduce.md';
import CardCreate, { getColConfig, getTitles } from 'chat-list/components/card-create';
import { ChatState } from 'chat-list/store/chatContext';
import {
  buildSheetCreateMessages,
  buildTableCreateMessages,
  extractTableInfoFromMd,
  transformToFieldFormat,
} from './util';
import { IMessageBody } from 'chat-list/types/chat';
import colors from 'chat-list/data/templates/colors';
import sheet from '@api/sheet';
import { FileSpreadsheet } from 'lucide-react';
import systemPrompt from './prompts/prompt-v5.md'
import { arrayToMarkdownTable, extractJsonDataFromMd } from 'chat-list/utils';
import parseImage, { parseImages } from 'chat-list/utils/image';
import CardLanguage from 'chat-list/components/card-language'
// import second from 'tes'

export class CreateSheet extends ChatPluginBase implements IChatPlugin {
  context: ChatState;
  name = 'Create Sheet';
  icon = FileSpreadsheet;
  model = async () => {
    return {
      temperature: 0,
      prompt: prompt,
    };
  };
  action = 'create';
  description = 'Create sheet by table name or data requirements';
  placeholder = 'Input the table name to create it';
  introduce = introduce;
  accept = {
    'image/png': ['.png'],
    'image/jpeg': ['.jpg', '.jpeg'],
    'text/pdf': ['.pdf'],
    'text/plain': ['.txt'],
    'application/msword': ['.doc', '.docx'],
  }
  quickReplies = (input: string) => {
    return searchTemplate(input) as QuickReplyItemProps[];
  };
  onQuickReply = (item: QuickReplyItemProps) => {
    const fields: string[] = getTemplate(item.name);
    this.sendMsg?.(this.buildChatMessage(<CardCreate name={item.name} fields={fields} />, 'card'));
  };
  // transfer = async (input: IChatMessage) => {
  //   // GPT发送的消息，拦截，自定义一些操作
  //   const content = input.content;
  //   const info = extractTableInfoFromMd(content as string);
  //   if (!info?.columns || info?.columns.length <= 0) {
  //     return this.buildChatMessage('Sorry, no table information was detected, Your can try again or change another name.', 'text')
  //   }
  //   const fields = transformToFieldFormat(info.columns, info.options);
  //   this.sendMsg(this.buildChatMessage(<CardCreate name={info.tableName} fields={fields} />, 'card'))
  //   const titles = getTitles(fields);
  //   const options = colors[0];
  //   await sheet.initSheet(info.tableName, titles, options);
  //   const colConfig = getColConfig(fields);
  //   await sheet.setDataValidationAfterRow(1, colConfig, []);
  // };
  // showTableCard = async (info: { tableName: string, data: string[][] }) => {
  //   // const fields = transformToFieldFormat(info.columns, info.options);
  //   this.sendMsg(this.buildChatMessage(<CardCreate name={info.tableName} fields={fields} />, 'card'))
  //   const titles = getTitles(fields);
  //   const options = colors[0];
  //   await sheet.initSheet(info.tableName, titles, options);
  //   const colConfig = getColConfig(fields);
  //   await sheet.setDataValidationAfterRow(1, colConfig, []);
  // };
  onSend = (input: IChatMessage) => {
    return input;
  };
  createTableByContent = async (content: string, from: any) => {
    this.context.setTyping(true);
    const msgs: any = [
      {
        role: 'system',
        content: systemPrompt
      },
      {
        role: 'user',
        content: content
      }
    ]

    const result = await this.context.chat({
      messages: msgs,
      temperature: 0.7,
    });

    const info = extractJsonDataFromMd(result.content as string);

    if (info && Array.isArray(info.data) && info.data.length > 0 && Array.isArray(info.data[0]) && info.data[0].length > 0) {
      const mark = arrayToMarkdownTable(info.data)
      await this.sendTaskSuccessMsg(mark, from);
      // this.showTableCard(info);
      await sheet.initSheet(info.tableName, info.data[0]);
      await sheet.setValues(info.data);

    } else {
      await this.sendTaskSuccessMsg(result.content, from);
    }
  }
  createTableByMessage = async (message: IChatMessage) => {
    this.context.setTyping(true);

    this.shortTermMemory.push({
      role: 'user',
      content: message.content
    })

    const { content } = await this.context.chat({
      messages: this.shortTermMemory,
      temperature: 0.7,
    });

    this.shortTermMemory.push({
      role: 'user',
      content: content
    })

    const info = extractJsonDataFromMd(content as string);

    if (info && Array.isArray(info.data) && info.data.length > 0 && Array.isArray(info.data[0]) && info.data[0].length > 0) {
      const mark = arrayToMarkdownTable(info.data)
      this.sendTaskSuccessMsg(mark, message.from);
      // this.showTableCard(info);
      await sheet.initSheet(info.tableName, info.data[0]);
      await sheet.setValues(info.data);

    } else {
      this.sendTaskSuccessMsg(content, message.from);
    }
  };
  onReceive = async (message: IChatMessage) => {
    // analyze input content is include sheet name
    try {
      if (this.shortTermMemory.length == 0) {
        this.shortTermMemory.push({
          role: 'system',
          content: systemPrompt
        })
      }
      // const messages = buildTableCreateMessages(
      //   message.content as string
      // ) as IMessageBody[];
      if (message.type === 'file') {
        if (message.files.some(p => p.type.startsWith('image'))) {
          // message.content =
          const msg = this.buildChatMessage(<CardLanguage title='Select Target Language' onChange={async ({ target }) => {

            const result = await parseImages(message.files.filter(p => p.type.startsWith('image')), target.value);
            const fileContents = result.map((file: any) => {
              return file['content']
            });
            for (let i = 0; i < fileContents.length; i++) {
              const fileContent = fileContents[i];
              this.context.appendMsg(this.buildChatMessage(`
This is text extracted from an image, and the recognition might not be entirely accurate. Ensure the image is clear.
\`\`\`
${fileContent}
\`\`\`
`
                , 'text'));

              await this.createTableByContent(fileContent, message.from);

            }
          }} />, 'card');

          this.context.appendMsg(msg);

        } else {
          message.files.forEach((file: File & { content: string }) => {
            this.shortTermMemory.push({
              role: 'user',
              content: file.content,
            })
          })
          await this.createTableByMessage(this.buildChatMessage('Help me create table based on above file content', 'text', message.from.name));
        }
      } else {
        await this.createTableByMessage(message);
      }

    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from)
    }
    return;
  };
}

export default new CreateSheet();
