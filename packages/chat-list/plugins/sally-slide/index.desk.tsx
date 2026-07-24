import { ChatPluginBase, DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage, QuickReplyItem } from 'chat-list/types/message';
import React from 'react';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce';
import ContextSlide from 'chat-list/components/context-slide';
// import SlideRender from 'chat-list/components/render-slide';
import CardPrompts from 'chat-list/components/card-prompts';
import CardSkills from 'chat-list/components/card-skills';
import ContextChat from 'chat-list/components/context-chat';
// import SlideApiText from 'chat-list/components/slide-api-tester';
// import { main } from './eidt-slide'
// import slideApi from '@api/slide'
// import create from './slide'
// import pptxgenjs from 'pptxgenjs'
// import { base64ToBlob } from 'chat-list/utils';
// import images from 'chat-list/utils/image';
// import { slides } from './eidt-slide'
export class Start extends ChatPluginBase implements IChatPlugin {
  name = 'Sally';
  icon = sallyPng;
  // model = null;
  action = "sally";
  mode = 'chat';
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');
  description = "Your AI Assistant, powered by GPT or Gemini.";
  introduce = () => {
    return (
      <>
        {/* <CardIntroduce /> */}
        <CardPrompts />
        <CardSkills />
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
    // const logs: string[] = [];
    // const log = (...args: any[]) => {
    //   logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
    // };
    // for (const slideFunc of slides) {
    //   const result = await slideFunc(slideApi, log);
    //   logs.push(JSON.stringify(result, null, 2));
    // }
    // // const result = await main(slideApi, log)
    // // logs.push(JSON.stringify(result, null, 2));
    // this.context.appendMsg(this.buildChatMessage(logs.join('\n'), 'text'));
    // const result = await slideApi.get_slides_overview();
    // this.context.appendMsg(this.buildChatMessage(JSON.stringify(result), 'text'));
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
  tools: any[] = ['search', 'get_slides_overview', 'get_slide_detail', 'get_selection', 'get_page_content', 'create_slide', 'edit_slide', 'run_cli', 'wiki', 'python_interpreter'];
  agents: any[] = ['uml', 'vision', 'python'];
  renderMessageContext = (context: string) => {
    try {
      const data = JSON.parse(context);
      return (
        <ContextSlide type={data.type} text={data.text} slides={data.slides} />
      );
    } catch (e) {
      return (
        <span>{context}</span>
      );
    }
  };
  renderMessageContext = (context: string, items?: DataContextItem[]) => {
    return (
      <ContextChat content={context} items={items} />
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
  // render = () => {
  //   // return (
  //   //   <SlideApiText />
  //   // )
  // }

}

export default new Start();
