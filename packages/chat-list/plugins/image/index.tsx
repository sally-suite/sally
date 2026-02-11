import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
// import { Image } from 'lucide-react';
import instruction from './prompts/instruction.md';
import description from './prompts/description.md';

import ImageRender from 'chat-list/components/render-image';
import React from 'react';
import i18n from 'chat-list/locales/i18n';
import paintingPng from 'chat-list/assets/img/paint.png';
import { blobToBase64Image, buildChatMessage, resizeImg } from 'chat-list/utils';
import { IMessageBody } from 'chat-list/types/chat';
import { chat } from 'chat-list/service/message';
import modelApi from '@api/gpt'

export class Vision extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('agent.image', 'Generate Image');
  icon = paintingPng;
  mode = 'chat';
  action = 'image';
  models = ['gemini-3-pro-image']
  tools: any[] = ['search', 'insert_text'];
  fileConfig = {
    accept: {
      text: false,
      image: true,
      xlsx: false,
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 2,
    multiple: true,
  };
  // mode?: ModeType = 'custom'
  shortDescription = i18n.t('agent.image.short_description');
  description = description;
  instruction = instruction;
  placeholder = i18n.t('agent:image_placeholder', "Describe the image you want to generate, such as 'a photo of a cat sitting on a sofa'");
  introduce = i18n.t('agent:image_introduction', '');
  // placeholder = i18n.t('agent.image.short_description');
  // introduce = introduce;
  onQuickReply = async (item: QuickReplyItem): Promise<any> => {
    return [];
  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  convertMessage = async (message: IChatMessage): Promise<IMessageBody> => {
    const { type, text, files } = message;
    const ps = files.filter(p => p.type.startsWith('image')).map(async (file) => {
      const base64 = await blobToBase64Image(file);
      const url = await resizeImg(base64, 1024, 1024);
      // console.log(url)
      return {
        type: 'image_url',
        image_url: {
          url
        }
      };
    });

    const images = await Promise.all(ps);
    const msgs: any = [{ type: 'text', text: text }, ...images];
    return {
      role: 'user',
      content: msgs
    };
  };
  onReceive = async (message: IChatMessage) => {
    const { appendMsg, model, provider } = this.context;
    const { type, text, files } = message;
    if (provider == 'siliconflow') {
      try {
        const images = files?.filter(p => p.type.startsWith('image')) || [];
        let payload: any = {
          model,
          prompt: text
        };
        if (images.length > 0) {
          const base64 = await blobToBase64Image(images[0]);
          const image = await resizeImg(base64, 1024, 1024);
          payload = {
            ...payload,
            image,
            num_inference_steps: 20,
            cfg: 4
          }
        } else {
          payload = {
            ...payload,
            image_size: "1024x1024",
            batch_size: 1,
            num_inference_steps: 20,
            guidance_scale: 7.5
          }
        }
        const result: any = await modelApi.generateImages(payload);
        const res = {
          role: 'assistant' as const,
          content: text,
          images: result.images?.map((item: any) => {
            return {
              type: 'image_url',
              image_url: {
                url: item.url
              }
            }
          }) || []
        }
        this.push(res);
        if (res.images?.length > 0) {
          const imgStr = res.images.map((img: any) => {
            return `![image](${img?.image_url?.url})`
          }).join('\n');
          const msg = buildChatMessage(imgStr, 'text', 'assistant');
          appendMsg(msg);
        }
        return res;
      } catch (e) {
        console.error(e);
        appendMsg(buildChatMessage("An exception occurs when generating images, please make sure use the correct language model, and try again."));
        return;
      }
    }
    try {
      const content = text;
      let msg: any = message;
      if (type == 'parts') {
        msg = await this.convertMessage({ text: content, files, type: 'parts' } as any);
      } else {
        msg = { role: 'user', content }
      }

      // 保留最近的10条对话
      if (this.memory.length > 4) {
        // 移除前两条
        this.memory.splice(0, 2);
      }

      this.push(msg);
      const result = await chat({
        messages: this.memory,
        model,
        stream: false
      }) as any;

      // 处理result.images，返回的images里存在重复url的问题，需要去重
      const uniqueImages = result.images?.filter((item: any, index: number, self: any[]) => {
        // 只比较前300个字符，避免url过长影响比较
        return self.findIndex((t: any) => t.image_url.url.slice(0, 300) === item.image_url.url.slice(0, 300)) === index;
      })

      result.images = uniqueImages;

      this.push(result);

      if (result.content) {
        const msg = buildChatMessage(result.content, 'text', 'assistant');
        appendMsg(msg);
      }
      //result.images?.[0]?.image_url?.url
      if (result.images?.length > 0) {
        const imgStr = result.images.map((img: any) => {
          return `![image](${img?.image_url?.url})`
        }).join('\n');
        const msg = buildChatMessage(imgStr, 'text', 'assistant');
        appendMsg(msg);
      }
      return result;
    } catch (e) {
      console.error(e);
      appendMsg(buildChatMessage("An exception occurs when generating images, please make sure use the correct language model, and try again."));
      return;
    }

  };
  render() {
    return <ImageRender />;
  }
}

export default new Vision();
