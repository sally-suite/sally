import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { IMessageBody } from "chat-list/types/chat";
import instruction from './promps/instruction.md'
import { getSheetInfo } from "chat-list/service/sheet";
import React from "react";
import i18n from 'chat-list/locales/i18n';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce';
// import introduce from './promps/introduce.md'
import { blobToBase64Image, resizeImg } from "chat-list/utils";
import { dataRangeAnalyzeMixin } from '../_mixins/sheet';
import ContextSheet from "chat-list/components/context-sheet";
import sheetApi from '@api/sheet';

/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  constructor(...mixins: any[]) {
    super(...mixins)
  }
  name = "Sally";
  icon = sallyPng;
  model = {
    prompt: ``,
    temperature: 0.7
  }
  action = "sally";
  placeholder = i18n.t('sheet.agent.sally.placeholder', "Chat with me Or @ agent to help you.");
  shortDescription = "";
  description = "Your AI Assistant, help you edit sheet, powered by GPT or Gemini.";
  instruction = instruction;
  // introduce = introduce;
  introduce = () => {
    return <CardIntroduce />
  }
  fileConfig = {
    accept: {
      text: true,
      image: true
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 3,
    multiple: true,
  };
  // quickReplies = () => {
  //   // const { colAgents = [], plugins } = this.context;
  //   // const agents = (colAgents || []).filter(agent => {
  //   //   if (!agent.enable) {
  //   //     return false;
  //   //   }
  //   //   const plg = plugins.find(p => p.action == agent.id);
  //   //   if (plg) {
  //   //     return plg.render
  //   //   }
  //   //   return true;
  //   // }).map((agent) => {
  //   //   return {
  //   //     code: agent.id,
  //   //     name: capitalizeFirstLetter(i18n.t(`sheet.agent.${agent.id}` as any, agent.name)),
  //   //     tip: i18n.t(`sheet.agent.${agent.id}.short_description`, agent.name)
  //   //   }
  //   // });

  //   // return [
  //   //   ...agents,
  //   //   // {
  //   //   //   code: 'test',
  //   //   //   name: 'test'
  //   //   // }
  //   // ]

  //   // const { agentTools = [], setAgentTool } = this.context;
  //   // const agents = (agentTools || []).filter(tool => {
  //   //   if (!tool.enable) {
  //   //     return false;
  //   //   }
  //   //   const plg = this.tools.find(p => p == tool.id);
  //   //   if (plg) {
  //   //     return true;
  //   //   }
  //   //   return false;
  //   // }).map((tool) => {
  //   //   return {
  //   //     code: tool.id,
  //   //     name: capitalizeFirstLetter(i18n.t(`tool:${tool.id}` as any, tool.name)),
  //   //     onRemove: (id: string) => {
  //   //       setAgentTool(id, false)
  //   //     }
  //   //   }
  //   // });

  //   return [
  //     // ...agents,
  //     {
  //       code: 'test',
  //       name: 'test'
  //     }
  //   ]

  //   // return [];
  // };
  // onQuickReply = async (item: QuickReplyItem) => {
  //   // if (item.code === 'test') {
  //   //   sheetApi.createPivotTable({
  //   //     title: 'Sales',
  //   //     rows: ['City'],
  //   //     columns: [],
  //   //     values: [{
  //   //       title: 'Sales',
  //   //       summarize_by: 'SUM',
  //   //       show_as: 'DEFAULT'
  //   //     }, {
  //   //       title: 'Orders',
  //   //       summarize_by: 'SUM',
  //   //       show_as: 'PERCENT_OF_GRAND_TOTAL'
  //   //     }, {
  //   //       title: 'Revenue',
  //   //       summarize_by: 'SUM',
  //   //       show_as: 'PERCENT_OF_GRAND_TOTAL'
  //   //     }],
  //   //     filters: [],
  //   //     source_range: "E9:H28"
  //   //   })
  //   //   return;
  //   // }
  //   // const { appendMsg, setDataContext, plugins, setPlugin, setMode } = this.context;
  //   // if (item.code === 'setting') {
  //   //   appendMsg?.(this.buildChatMessage(
  //   //     <CardFormulaInfo
  //   //       onSubmit={(content: string) => {
  //   //         console.log(content);
  //   //         setDataContext(content);
  //   //         appendMsg(buildChatMessage(content, 'text', 'user'));
  //   //       }}
  //   //     />, 'card'));
  //   // } else {
  //   //   const plg = plugins.find(p => p.action == item.code);
  //   //   setMode('custom');
  //   //   setPlugin(plg)
  //   // }
  //   // const result = await sheetApi.get();
  //   // console.log(result)
  //   // if (item.code === 'test') {
  //   //   await sheetApi.AddChart({
  //   //     type: 'Pie',
  //   //     title: 'aaa',
  //   //     xAxisTitle: 'City',
  //   //     yAxisTitle: 'a',
  //   //     yAxisTitles: ['Sales'],
  //   //     isStack: false,
  //   //   })
  //   // } else {
  //   //   const h = await getHeaderList();
  //   //   console.log(h)
  //   // }

  //   sheetApi.createPivotTable({
  //     source_range: "A1:D11",
  //     title: 'Sales',
  //     rows: [0],
  //     columns: [],
  //     values: [
  //       {
  //         index: 1,
  //         title: 'Sales',
  //         summarize_by: 'SUM',
  //         show_as: 'DEFAULT'
  //       },
  //       {
  //         index: 2,
  //         title: 'Orders',
  //         summarize_by: 'SUM',
  //         show_as: 'PERCENT_OF_GRAND_TOTAL'
  //       },
  //       {
  //         index: 3,
  //         title: 'Revenue',
  //         summarize_by: 'SUM',
  //         show_as: 'PERCENT_OF_GRAND_TOTAL'
  //       }
  //     ],
  //     chartConfigs: [
  //       {
  //         chartType: 'Bar',
  //         titleSuffix: 'Chart',
  //         position: [0, 0],
  //         yValues: [1]
  //       },
  //       {
  //         chartType: 'Line',
  //         titleSuffix: 'Chart',
  //         position: [0, 0],
  //         yValues: [2]
  //       }
  //     ]
  //   });

  // };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools = ['generate_table', 'complete_table', 'generate_function', 'generate_pivot_table', 'code_interpreter'];
  agents = ['intelligent', 'translate', 'vision', 'python', 'vba'];
  injectContext = async () => {
    return await getSheetInfo()
  }
  renderMessageContext = (context: string) => {
    // const sheetInfo: ISheetInfo = JSON.parse(context);
    return (
      <ContextSheet address={context} />
    )
  }
  convertMessage = async (message: IChatMessage): Promise<IMessageBody> => {
    const { text, files } = message;
    const ps = files.filter(p => p.type.startsWith('image')).map(async (file) => {
      const base64 = await blobToBase64Image(file);
      const url = await resizeImg(base64, 512, 512)
      // console.log(url)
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
  // getTableImage: () => Promise<any>;
  // analyzeDataRange: (content: string) => Promise<void>;
  // showSheetInfo: (message: IChatMessage) => void;
  onReceive = async (message: IChatMessage) => {
    console.log(message)
    const { setTyping } = this.context;
    setTyping(true);

    if (!message.content) {
      return;
    }

    if (message.mentions.length == 0 && this.memory.length == 0) {
      setTyping(true);
      if ((this as any).showSheetInfo) {
        await (this as any).showSheetInfo(message);
        return;
      }
    }
    return await super.onReceive(message)
  }
}
export default new Main(dataRangeAnalyzeMixin);
