import { QuickReplyItemProps } from "@chatui/core";
import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { IChatMessage } from "chat-list/types/message";
import { ChatState } from "chat-list/store/chatContext";
import React from "react";
import { buildCreateTaskPrompt, parseNextTask, parseTaskList, parseTaskResult } from "./util";
import { ITask } from "chat-list/types/task";
import CardTaskList from 'chat-list/components/card-tasks/list'
// import CardProgress from 'chat-list/components/card-tasks/progress'
import { SHEET_CHAT_TASK_AUTO_EXEC } from "chat-list/config/task";
import { getLocalStore } from "chat-list/local/local";
// import { shortTermMemory } from 'chat-list/utils/chat'
import { Glasses } from "lucide-react";
import introduce from './promps/introduce.md'
import CardConfirm from 'chat-list/components/card-confirm'
import analyzSummary from './promps/analyz-summary.md'
import { arrayToMarkdownTable } from "chat-list/utils";
import { getValues } from 'chat-list/service/sheet';
import instruction from './promps/instruction.md';
import { toolMap, tools } from 'chat-list/tools/sheet';
/**
 * Main service, task split ,plan
 */
export class Analyst extends ChatPluginBase implements IChatPlugin {
  name = "Data Analyst";
  icon = Glasses;
  // model = null;
  action = "analyst";
  placeholder = "This sheet data is about...and I want to analyze...";
  description = "Plan and execute data analysis tasks.";
  instruction = instruction;
  introduce = introduce;
  quickReplies = (input: string) => {
    return [] as QuickReplyItemProps[];
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  // conversationMemory: IMessageBody[] = [];
  currentTask: ITask;
  taskList: ITask[] = [];
  step = 0;
  round = 10;
  dateset: string;
  retries: any = {};
  reset() {
    this.currentTask = null;
    // this.shortTermMemory = [];
    this.taskList = [];
    this.step = 0;
    this.dateset = '';
    this.retries = {};
  };
  getDataByMarkdown = async () => {
    const values = await getValues();
    return arrayToMarkdownTable(values);
  }
  nextTask = async (task: ITask) => {
    if (task) {
      if (this.step > this.round) {
        this.sendMsg(this.buildChatMessage(<CardConfirm
          title="Task Status Confirmation"
          content={`This task has executed over ${this.round} rounds. Please confirm whether to continue?`}
          onOk={() => {
            this.step = 0;
            this.currentTask = task;
            console.log('exec task', this.currentTask.skill, this.currentTask.task);
            const newMsg = this.buildChatMessage(this.currentTask.task, 'text', this.currentTask.skill);
            this.sendMsg(newMsg);
          }}
          onCancel={() => {
            this.reset();
            this.sendMsg(this.buildChatMessage('Ok, Task Cancelled', 'text'));
            this.context.setTyping(false);
          }}
        />, 'card', ''));
        return;
      }
      this.step++;
      this.currentTask = task;
      console.log('exec task', this.currentTask.skill, this.currentTask.task);
      const newMsg = this.buildChatMessage(this.currentTask.task, 'text', this.currentTask.skill);
      this.sendMsg(newMsg);
    } else {
      this.shortTermMemory.push({
        role: 'user',
        content: analyzSummary
      })
      this.context.appendMsg(this.buildChatMessage(`All tasks have been completed, I'll summarize a data analysis for you`, 'text'));
      setTimeout(async () => {
        this.context.setTyping(true);
        const { content } = await this.context.chat({ messages: this.shortTermMemory, temperature: 0.8 });
        this.shortTermMemory.push({
          role: 'assistant',
          content: content
        });
        this.sendMsg(this.buildChatMessage(content, 'text'));
        const askQuestMsg = `You can ask me questions about this data analysis report, Or clean messages and start another analyze task.`;
        this.sendMsg(this.buildChatMessage(askQuestMsg, 'text'))
        this.shortTermMemory.push({
          role: 'assistant',
          content: askQuestMsg
        })
        this.reset();
        this.context.setTyping(false);
      }, 0);
    }
  }
  updateTaskStatus = async (id: number, status: ITask['status']) => {
    const task = this.taskList.find(t => t.id === id);
    if (task) {
      task.status = status;
      // this.sendMsg(this.buildChatMessage(<CardProgress tasks={this.taskList} />, 'card'));
    }
  }
  confirmTasks = async (tasks: ITask[]): Promise<ITask[]> => {
    return new Promise((resolve, reject) => {
      this.context.appendMsg(this.buildChatMessage(<CardTaskList
        tasks={tasks}
        onConfirm={async (tasks) => {
          resolve(tasks)
        }}
      />))
    });
  }
  onReceive = async (message: IChatMessage) => {
    const { content: input, role } = message;
    this.context.setTyping(true);
    if (this.shortTermMemory.length > 0) {
      this.shortTermMemory.push({
        role: 'user',
        content: message.content
      })
      const { content } = await this.context.chat({ messages: this.shortTermMemory, temperature: 0.8 });
      this.shortTermMemory.push({
        role: 'assistant',
        content: content
      })
      this.sendMsg(this.buildChatMessage(content, 'text'));
    } else {
      this.dateset = await this.getDataByMarkdown();
      const systemContext = buildCreateTaskPrompt(input as string, this.dateset, tools)
      this.shortTermMemory = []
      this.shortTermMemory.push(systemContext);
      const { content } = await this.context.chat({ messages: this.shortTermMemory, temperature: 0.8 });
      const parsedTasks = parseTaskList(content);
      const finalTasks = await this.confirmTasks(parsedTasks);
      let taskhistory = '';
      for (let i = 0; i < finalTasks.length; i++) {
        this.context.setTyping(true);
        const task = finalTasks[i];
        console.log(task.task)
        const res = await toolMap[task.skill](task.task);
        const returnMsg = `Task ${task.id} is done.` + ((res ? `the task result is ${res}` : '') + '\n');
        taskhistory += returnMsg
        this.context.appendMsg(this.buildChatMessage(returnMsg, 'text'));
      }
      this.shortTermMemory.push({
        role: 'user',
        content: `${analyzSummary} \n Task History:\n ${taskhistory} \n Base on all tasks completed, please help me summarize a data analysis for me.`
      })
      this.context.setTyping(true);
      const result = await this.context.chat({ messages: this.shortTermMemory, temperature: 0.8 });
      this.context.appendMsg(this.buildChatMessage(result.content, 'text'));
    }

    return;
  };
}

export default new Analyst();
