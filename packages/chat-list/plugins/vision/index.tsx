import { QuickReplyItemProps } from '@chatui/core';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { IMessageBody, LlmModel } from 'chat-list/types/chat';
import { ScanEye } from 'lucide-react';
import introduce from './prompts/introduce.md'
import { blobToBase64Image } from 'chat-list/utils';

export class Vision extends ChatPluginBase implements IChatPlugin {
  name = 'Vision';
  icon = ScanEye;
  models = [LlmModel.GEMINI_PRO]
  model = async () => {
    return {
      temperature: 0,
      prompt: '',
    };
  };
  fileConfig = {
    accept: {
      image: true
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 5,
    multiple: false,
  };
  action = 'vision';
  description = 'Extract information from images like infographics, charts, figures, tables.';
  instruction = 'Extract information from images like infographics, charts, figures, tables.';
  placeholder = 'Upload an image and tell me your requirements.';
  introduce = introduce;
  quickReplies = (input: string) => {
    return [];
  };
  onQuickReply = async (item: QuickReplyItemProps): Promise<any> => {
    return [];
  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  convertMessage = async (message: IChatMessage): Promise<IMessageBody> => {
    const { type, text, files } = message;
    const ps = files.filter(p => p.type.startsWith('image')).map(async (file) => {
      const url = await blobToBase64Image(file);
      return {
        type: 'image_url',
        image_url: {
          url
        }
      }
    });

    const images = await Promise.all(ps);
    const msgs: any = [{ type: 'text', text: text }, ...images];
    return {
      role: 'user',
      content: msgs
    }
  }
  text: string;
  images: File[];
  onReceive = async (message: IChatMessage) => {
    const { setTyping, chat } = this.context;
    const { type, text, files } = message;

    try {
      setTyping(true);
      if (type == 'file') {
        this.images = files;
        if (!this.text) {
          this.context.appendMsg(this.buildChatMessage('Could you provide more details about your requirements or questions related to this image?'))
          return;
        }
        // this.text = '';
      }
      if (type === 'text') {
        this.text = text;
        if (!this.images) {
          this.context.appendMsg(this.buildChatMessage('Could you please upload the image?'))
          return;
        }
      }

      if (type == 'parts') {
        // const msg = await this.convertMessage(message);
        // const reuslt = await chat({
        //   model: 'gemini-pro-vision',
        //   messages: [msg]
        // });
        // await this.sendTaskSuccessMsg(reuslt.content, message.from);
        this.text = text;
        this.images = files;
      }

      if (this.text && this.images) {
        const msg = await this.convertMessage({ text: this.text, files: this.images, type: 'parts' } as any);
        const reuslt = await chat({
          model: 'gemini-pro-vision',
          messages: [msg]
        });
        await this.sendTaskSuccessMsg(reuslt.content, message.from);
        this.text = '';
        this.images = null;
      }

    } catch (e) {
      this.sendTaskFailedMsg(e.message, message.from)
    } finally {
      setTyping(false);
    }
    return;
  };
}

export default new Vision();
