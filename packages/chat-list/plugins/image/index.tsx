import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin, ModeType } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { GptModel, IMessageBody, LlmModel } from 'chat-list/types/chat';
// import { Image } from 'lucide-react';
import introduce from './prompts/introduce.md'
import instruction from './prompts/instruction.md'
import description from './prompts/description.md'

import { blobToBase64Image, resizeImg } from 'chat-list/utils';
import ImageRender from 'chat-list/components/render-image'
import React from 'react';
import i18n from 'chat-list/locales/i18n';
import { ImageGenerations } from 'chat-list/types/image';
import gpt from '@api/gpt'

export class Vision extends ChatPluginBase implements IChatPlugin {
  name = i18n.t('agent.image', 'Image')
  icon = '🎨';
  mode = 'custom';
  action = 'image';
  // mode?: ModeType = 'custom'
  shortDescription = 'Input image';
  description = description;
  instruction = instruction;
  placeholder = 'Input your image generation prompt';
  introduce = introduce;
  onQuickReply = async (item: QuickReplyItem): Promise<any> => {
    return [];
  };
  onSend = (input: IChatMessage) => {
    return input;
  };
  onReceive = async (message: IChatMessage) => {
    const { appendMsg } = this.context;
    if (!message.content) {
      return;
    }
    const result: ImageGenerations = await gpt.generateImages({
      prompt: message.content,
      n: 1,
      style: 'vivid',
      model: 'dall-e-3',
      response_format: 'url'
    });
    console.log(result);
    if (result?.data?.[0].b64_json) {
      // const content = `![image](data:image/png;base64,${result.data[0].b64_json})\n\n**Prompt:**\n\n${result?.data?.[0].revised_prompt}`
      const content = `![image](data:image/png;base64,${result.data[0].b64_json})`
      const msg = this.buildChatMessage(content, 'text', message?.from?.name, 'assistant');
      appendMsg(msg);
      return msg;
    } if (result?.data?.[0].url) {
      // const content = `![image](${result.data[0].url})\n\n**Prompt:**\n\n${result?.data?.[0].revised_prompt}`
      const content = `![image](${result.data[0].url})`
      const msg = this.buildChatMessage(content, 'text', message?.from?.name, 'assistant');
      appendMsg(msg);
      return msg;
    } else {
      const msg = this.buildChatMessage('Task failed', 'text', 'assistant');
      appendMsg(msg);
      return msg;
    }
  };
  render() {
    return <ImageRender />
  }
}

export default new Vision();
