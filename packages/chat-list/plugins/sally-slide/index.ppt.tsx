import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage, QuickReplyItem } from 'chat-list/types/message';
import React from 'react';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce';
import ContextSlide from 'chat-list/components/context-slide';
import SlideRender from 'chat-list/components/render-slide';
import CardPrompts from 'chat-list/components/card-prompts';
import SlideApiText from 'chat-list/components/slide-api-tester';

// import slideApi from '@api/slide'
// import create from './slide'
// import pptxgenjs from 'pptxgenjs'
// import { base64ToBlob } from 'chat-list/utils';
// import images from 'chat-list/utils/image';

export class Start extends ChatPluginBase implements IChatPlugin {
  name = 'Sally';
  icon = sallyPng;
  // model = null;
  action = "sally";
  mode = 'custom';
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');
  description = "Your AI Assistant, powered by GPT or Gemini.";
  introduce = () => {
    return (
      <>
        <CardIntroduce />
        <CardPrompts />
      </>
    )
  };
  quickReplies = () => {
    return [
      // {
      //   code: 'test',
      //   name: 'test'
      // },
      // {
      //   code: 'test2',
      //   name: 'test2'
      // }
    ]
  }
  onQuickReply = async (item: QuickReplyItem) => {
    // const { appendMsg } = this.context;
    // appendMsg(this.buildChatMessage(mark, 'text'))
    // docApi.insertText(mark)
    // if (item.code === 'test') {
    //   const pres = new pptxgenjs();
    //   const imageCache = images.values();
    //   if (imageCache) {
    //     (pres as any).imageCache = imageCache;
    //   }

    //   const result = await create(pres);
    //   // console.log(result)

    //   try {
    //     await slideApi.insertSlidesFromBase64?.(result);
    //   } catch (e) {
    //     const blob = base64ToBlob(result, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    //     const url = URL.createObjectURL(blob);
    //     const a = document.createElement('a');
    //     a.href = url;
    //     a.download = 'presentation.pptx';
    //     document.body.appendChild(a);
    //     a.click();
    //     document.body.removeChild(a);
    //     URL.revokeObjectURL(url);
    //   }
    // } else if (item.code === 'test2') {
    //   alert('test2')
    // }


  }
  instruction = instruction;
  fileConfig = {
    accept: {
      xlsx: true,
      text: true,
      image: true
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: false,
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = ['search', 'get_page_content', 'get_selected_slides', 'create_slide', 'generate_speaker_notes', 'open_drawio'];
  agents: any[] = ['uml', 'vision', 'python'];
  // injectContext = async () => {
  //   const text = await docApi.getSelectedText();
  //   if (text) {
  //     return `I HAVE SELECTED TEXT:\n\n"""\n${text}\n"""`
  //   }
  //   return "I DIDN'T SELECTED SOME TEXT.";
  // }
  renderMessageContext = (context: string) => {
    const data = JSON.parse(context);
    return (
      <ContextSlide type={data.type} text={data.text} slides={data.slides} />
    );
  };
  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugins } = this.context;
    // const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.content) {
      return;
    }


    return await super.onReceive(message);
  };
  render() {
    return <SlideApiText />;
  }
}

export default new Start();
