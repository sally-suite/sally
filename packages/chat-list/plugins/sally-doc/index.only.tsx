import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { IChatResult, IMessageBody, LlmModel, } from 'chat-list/types/chat';
import CardTranslate from 'chat-list/components/card-translate-doc';
import React from 'react';
import promptSetting from './prompt'
import docApi from '@api/doc'
import { extractMentions, removeMentions } from 'chat-list/utils';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
// import introduction from './prompt/introduction.md'
import userApi from '@api/user';

// import introduction from './prompt/introduction.md'
export class Start extends ChatPluginBase implements IChatPlugin {
  name = 'Chat with GPT Gemini';
  icon = "👱‍♀️";
  models = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4, LlmModel.GEMINI_PRO]
  // model = null;
  action = "sally";
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');;
  description = "Your AI Assistant, powered by GPT or Gemini.";
  introduce = i18n.t('common.wellcome_message', `Hi! I'm Sally,How can I assist you today?`);
  instruction = instruction;
  fileConfig = {
    accept: {
      text: true
    },
    maxSize: 2 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  quickReplies = () => {
    const quickReplies: QuickReplyItem[] = [
      {
        code: 'translate',
        name: i18n.t('doc.translate', 'Translate'),
        icon: 'translate',
      },
      {
        code: 'summarize',
        name: i18n.t('doc.summarize', 'Summarize'),
        icon: '',
      },
      {
        code: 'optimize',
        name: i18n.t('doc.optimize', 'Optimize'),
        icon: '',
      },
      {
        code: 'contine_write',
        name: i18n.t('doc.contine_write', 'Contine writing'),
        icon: '',
      },
      {
        code: 'make_longer',
        name: i18n.t('doc.make_longer', 'Make longer'),
        icon: '',
      },
      {
        code: 'make_shorter',
        name: i18n.t('doc.make_shorter', 'Make shorter'),
        icon: '',
      },
      {
        code: 'make_titles',
        name: i18n.t('doc.make_titles', 'Make titles'),
        icon: '',
      },
      {
        code: 'formula',
        name: i18n.t('doc.agent.formula', 'Formula'),
        icon: '',
      },
    ];
    return quickReplies;
  };
  onQuickReply = async (item: QuickReplyItem) => {
    const { plugins, setPlugin } = this.context;

    if (item.code == 'translate') {
      this.sendMsg(this.buildChatMessage(<CardTranslate
        onTranslate={(text) => {
          this.sendMsg(
            this.buildChatMessage(text, 'text')
          );
        }}
      />, 'card'));
    } else if (item.code == 'formula') {
      const plg = plugins.find(p => p.action == item.code);
      setPlugin(plg)
    } else {
      this.context.setTyping(true)
      const prompt = promptSetting[item.code];
      const text = await docApi.getSelectedText();
      const result = await this.context.chat({
        messages: [
          {
            role: 'system',
            content: prompt
          },
          {
            role: 'user',
            content: text,
          }]
      });
      this.sendMsg(this.buildChatMessage(result.content, 'text'));
    }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = [];
  agents: any[] = [];
  handleToolCall = async (message: IChatMessage, response: IChatResult, toolMap: any, dataContext: string) => {
    const { tool_calls } = response;
    this.memory.push({ role: 'assistant', content: response.content, tool_calls: tool_calls })
    for (let i = 0; i < tool_calls.length; i++) {
      const tool_call = tool_calls[i];
      const name = tool_call.function.name;
      try {
        let res;
        if (typeof toolMap[name] === 'function') {
          res = await this.handleTools(tool_call, toolMap, dataContext)
        }
        if (typeof toolMap[name] === 'object') {
          res = await this.handleAgents(message, tool_call, toolMap)
        }

        if (typeof res === 'string') {

          this.memory.push({
            "tool_call_id": tool_call.id,
            "role": "tool",
            "name": name,
            "content": res,
          })
        } else if (typeof res == 'object' && typeof res.type === 'string') {
          this.memory.push({
            "tool_call_id": tool_call.id,
            "role": "tool",
            "name": name,
            "content": res.content
          })
        } else {
          this.memory.push({
            "tool_call_id": tool_call.id,
            "role": "tool",
            "name": name,
            "content": JSON.stringify(res),
          })
        }

      } catch (e) {
        this.memory.push({
          "tool_call_id": tool_call.id,
          "role": "tool",
          "name": name,
          "content": 'Task execution failure',
        })
      }

    }
  }
  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugins, chat, appendMsg, updateMsg } = this.context;
    // const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.content) {
      return;
    }

    let instruction = this.instruction;

    let dataContext = this.context.dataContext;
    if (dataContext) {
      instruction = `${this.instruction}\n\n${dataContext}`;
    } else if (this.injectContext) {
      const additionalContext = await this.injectContext();
      instruction = `${this.instruction}\n\n${additionalContext}`;
      dataContext = additionalContext;
    }
    const context: IMessageBody[] = [{
      role: 'system',
      content: instruction
    }];

    if (this.memory.length > 5) {
      this.memory = await this.summaryHistory(this.memory)
    }

    this.memory.push({
      role: 'user',
      content: message.content
    });

    if (message.mentions && message.mentions.length > 0) {
      // let other agent do this work
      const mentions = message.mentions;
      let allMsg = '';
      let lastReply = null;
      for (let i = 0; i < mentions.length; i++) {
        const agentName = mentions[i];
        const agent = plugins.find(p => p.action.toLowerCase() === agentName.toLowerCase());
        let nextMessage = message;
        if (lastReply) {
          nextMessage = lastReply ? lastReply.content + '\n' + message.content : message.content;
        }
        if (typeof nextMessage.content === 'string' && nextMessage.content.includes('@')) {
          nextMessage.mentions = extractMentions(nextMessage.content);
          nextMessage.content = removeMentions(nextMessage.content);
        }
        const msg = await agent.chatWithAgent(nextMessage);
        // appendMsg(msg);
        if (!msg) {
          continue;
        }
        lastReply = msg;
        allMsg += removeMentions(msg.content) + '\n';
      }
      if (allMsg) {
        this.memory.push({
          role: 'assistant',
          content: allMsg
        })
        return this.buildChatMessage(allMsg, 'text', message.from.name)
      } else {
        return;
      }
    }

    if (message.type == 'parts') {
      if (message.files.some(p => p.name.includes('png') || p.name.includes('jpg') || p.name.includes('jpeg'))) {
        const agent = plugins.find(p => p.action === 'vision');
        const msg = await agent.onReceive(message);
        return msg;
      }
    }
    // const msgs: any = this.buildContextMessage(message.content);
    const { tools, toolMap } = this.buildAllTools();
    const resMsg = this.buildChatMessage('', 'text');

    let isAppend = false;
    let loopCount = 20;
    // eslint-disable-next-line no-constant-condition
    const stream = true;
    while (--loopCount > 0) {
      const result = await chat({
        messages: context.concat(this.memory),
        temperature: 0.7,
        // functions,
        tools,
        stream
      }, (done: boolean, text: string) => {
        if (text.startsWith('{')) {
          return;
        }
        if (!text) {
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
        if (done) {
          this.memory.push({
            role: 'assistant',
            content: text
          })
          userApi.sentMessage({
            conversationId: this.conversationId,
            senderId: this.action,
            receiverId: message.from?.name,
            content: text,
            agent: this.action,
            model: this.context.model
          })
        }
      });

      if (!stream) {
        if (result.content) {
          if ((!result.tool_calls || result.tool_calls.length === 0)) {
            this.memory.push({ role: 'assistant', content: result.content })
            return this.buildChatMessage(result.content);
          } else {
            await this.handleToolCall(message, result, toolMap, dataContext)
          }

        } else if (result.tool_calls && result.tool_calls.length > 0) {
          await this.handleToolCall(message, result, toolMap, dataContext)
        } else {
          break;
        }
      } else {
        if (result.tool_calls && result.tool_calls.length > 0) {
          await this.handleToolCall(message, result, toolMap, dataContext)
        } else {
          break;
        }
      }
    }
    if (loopCount <= 0) {
      console.log('loopCount', loopCount)
      return this.buildChatMessage(`Sorry, I can't find the answer to your question. Please try again.`);
    }
  }
}

export default new Start();
