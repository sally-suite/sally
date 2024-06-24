import { QuickReplyItem } from "chat-list/types/message";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
// import CardProgress from 'chat-list/components/card-tasks/progress'
import instruction from './promps/instruction.md';
import CardTools from 'chat-list/components/card-tools'
import CardStock from 'chat-list/components/card-mystocks'
import React from "react";
// import StockRender from 'chat-list/components/render-stock';
// import { func } from 'chat-list/tools/stock/indicators/analyze-indicators'
// import i18n from 'chat-list/locales/i18n';

/**
 * Main service, task split ,plan
 */
export class Stocker extends ChatPluginBase implements IChatPlugin {
  name = "Stock";
  icon = '💹';
  // model = null;
  action = "stock";
  placeholder = "Please enter the stock symbol for the US marke and what techniques need to be used to analyze it?";
  shortDescription = "Analyze stock by techniques using AI.";
  description = instruction;
  instruction = instruction;
  introduce = () => {
    return (
      <>
        <CardTools introduction="Hello, I am a stock market analyst. I can assist you with technical analysis 📈." />
        <CardStock />
      </>
    )
  };
  quickReplies = () => {
    return [] as QuickReplyItem[];
  };
  onQuickReply = (quickReply: QuickReplyItem) => {
    // func({
    //   context: this.context
    // })
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  // injectContext = async () => {
  //   return await getSheetInfo()
  // }
  tools = ['search_news', 'analyze_indicators'];
  agents = ['vision']
  // render = () => {
  //   return <StockRender />
  // }
}

export default new Stocker();
