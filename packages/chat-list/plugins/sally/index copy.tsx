import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin, IModelConfig } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { parseNextTask } from "./util";
import { IMessageBody, LlmModel } from "chat-list/types/chat";
import { buildPluginFunctions, buildPluginTools } from "chat-list/service/chat";
import { search } from "chat-list/service/search";
import introduce from './promps/introduce.md'
import instruction from './promps/instruction.md'
import { tools, toolMap } from 'chat-list/tools/sheet'
import { buildChatMessage } from "chat-list/utils";
/**
 * Main service, task split ,plan
 */
export class Main extends ChatPluginBase implements IChatPlugin {
  name = "Chat with GPT";
  icon = "👱‍♀️";
  models = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4, LlmModel.GEMINI_PRO]
  model = {
    prompt: ``,
    temperature: 0.7
  }
  action = "sally";
  placeholder = "Chat with me Or @ agent to help you.";
  description = "Your AI Assistant, help you edit sheet, powered by GPT or Gemini.";
  instruction = instruction;
  introduce = introduce;
  fileConfig = {
    accept: {
      text: true,
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  quickReplies = (input: string) => {
    return [] as QuickReplyItemProps[];
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  conversationMemory: IMessageBody[] = [];
  currentTask: { name: string, requirement: string };
  step = 0;
  nextTask = async (input: string) => {
    const { content } = await this.context.chat({ messages: this.conversationMemory, temperature: 0.8 });
    const tasks = parseNextTask(content);
    if (tasks && tasks.length > 0) {
      this.currentTask = tasks[0];
      console.log('task', this.currentTask.name, this.currentTask.requirement);
      this.conversationMemory.push({
        role: 'assistant',
        content: content
      })
      const newMsg = this.buildChatMessage(this.currentTask.requirement, 'text', this.currentTask.name);
      this.sendMsg(newMsg);
    } else {
      this.currentTask = null;
      this.conversationMemory = [];
      this.sendMsg(this.buildChatMessage('Done', 'text'));
    }
  }
  buildContextMessage = (keyword: string) => {
    const { messages } = this.context;
    const context = [{
      role: 'system',
      content: this.instruction
    }];
    const msgs = messages.filter(p => p.content && typeof p.content == 'string').map((p) => {
      // if (p.content.length < 500) {
      //   return {
      //     role: p.role,
      //     content: p.content
      //   }
      // }
      // const result = search(keyword, p.content);
      return {
        role: p.role,
        content: p.content
      };
    });
    return context.concat(msgs).slice(-10);
  };
  onReceive = async (message: IChatMessage) => {
    const { setTyping, messages, plugin, mode, plugins, chat, appendMsg, updateMsg, sendMsg } = this.context;
    const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.text) {
      return;
    }

    if (this.shortTermMemory.length == 0) {
      this.shortTermMemory.push({
        role: 'system',
        content: this.instruction
      })
    }
    this.shortTermMemory.push({
      role: 'user',
      content: message.content
    })
    // const msgs: any = this.buildContextMessage(message.content);

    const resMsg = this.buildChatMessage('', 'text');
    let isAppend = false;
    const result = await chat({
      messages: this.shortTermMemory,
      temperature: 0.7,
      // functions,
      tools,
      stream: false
    }, (done: boolean, text: string) => {
      if (text.startsWith('{')) {
        return;
      }
      if (!isAppend) {
        resMsg.content = text;
        appendMsg(resMsg);
        isAppend = true;
      } else {
        resMsg.content = text;
        updateMsg(resMsg._id, resMsg)
      }
    });
    if (typeof result === 'object') {
      this.shortTermMemory.push({
        role: 'assistant',
        content: result.content,
        tool_calls: result.tool_calls
      })
      if (result.tool_calls && result.tool_calls.length > 0) {
        for (let i = 0; i < result.tool_calls.length; i++) {
          const tool_cal = result.tool_calls[i];
          const name = tool_cal.function.name;
          const content = JSON.parse(tool_cal.function.arguments)?.content || text;

          const func = toolMap[name]
          appendMsg(buildChatMessage(content, 'text', 'assistant', { name }));
          const res = await func(content);

          this.shortTermMemory.push({
            "tool_call_id": tool_cal.id,
            "role": "tool",
            "name": name,
            "content": res,
          })
        }
        const res = await chat({
          messages: this.shortTermMemory,
          temperature: 0.7,
          // functions,
          tools,
          stream: false
        }, (done: boolean, text: string) => {
          if (text.startsWith('{')) {
            return;
          }
          if (!isAppend) {
            resMsg.content = text;
            appendMsg(resMsg);
            isAppend = true;
          } else {
            resMsg.content = text;
            updateMsg(resMsg._id, resMsg)
          }
        });
        appendMsg(this.buildChatMessage(res.content, 'text', '', 'assistant'));
      } else {
        appendMsg(this.buildChatMessage(result.content));
      }
    }

  }
}
export default new Main();
