import { ChatPluginBase, DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import instruction from './prompt/instruction.enter.md';
import sallyPng from 'chat-list/assets/img/sally.png';
import { dataRangeAnalyzeMixin } from 'chat-list/plugins/_mixins/sheet';
// import CardTools from 'chat-list/components/card-tools';
import React from 'react';
import ContextChat from 'chat-list/components/context-chat';
import APIFunction from '@api/index';
import { injectSkillsDir } from 'chat-list/utils/skills-path';
import skillPrompt from './prompt/skill.enter.md';

// Skills directory on the host. Enterprise server exposes the shared skills
// path via GET /api/server-config (skillsPath); desktop falls back to
// ~/.Sally/skills. Fetched once and cached for the session.
let skillsDirCache: string | null = null;
const getSkillsDir = async (): Promise<string> => {
    if (skillsDirCache) return skillsDirCache;
    try {
        const cfg = await APIFunction.getServerConfig();
        if (cfg?.skillsPath) {
            skillsDirCache = cfg.skillsPath;
        }
    } catch {
        // no server-config (desktop / C-end) → keep the ~/.Sally/skills fallback
    }
    return skillsDirCache || '~/.Sally/skills';
};
// import mark from './mark.txt';

export class Start extends ChatPluginBase implements IChatPlugin {
  name = 'Sally';
  icon = sallyPng;
  // model = null;
  mode = 'chat';
  action = "sally";
  placeholder = "Message Sally";
  description = "Your AI Assistant";
  // introduce = i18n.t('common.wellcome_message', `Hi! I'm Sally, How can I assist you today?`);
  introduce = () => {
    return (
      <>
        {/* <CardTools introduction={''} /> */}
        {/* <CardAgents introduction={''} />
        <CardPrompts />
        <CardSkills /> */}
      </>
    );
  };
  instruction = instruction;
  fileConfig = {
    accept: {
      text: false,
      image: false
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 1,
    multiple: false,
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  quickReplies = () => {


    return [
      // {
      //   code: 'test1',
      //   name: 'test1'
      // },
      // {
      //   code: 'test2',
      //   name: 'test2'
      // }
    ];
  };
  onQuickReply = async () => {
    // const { appendMsg, setPlugins, plugins } = this.context;
    // appendMsg(this.buildChatMessage(mark, 'text'))
  };
  tools: any[] = ['run_cli', 'wiki', 'markdown_to_word', 'create_slide', 'file_read', 'file_write', 'file_insert', 'file_replace', 'file_delete', 'file_mkdir', 'file_grep', 'file_map', 'analyze_image', 'pdf_to_image'];
  agents: any[] = ['vision'];
  initialize = false;
  renderMessageContext = (context: string, items?: DataContextItem[]) => {
    return (
      <ContextChat content={context} items={items} />
    );
  };
  /**
   * Inject the whole skill execution prompt with the real skills directory.
   * Called by the base class on every turn (result is appended to the system
   * prompt). The {{SKILLS_DIR}} variable in skill.enter.md is replaced with
   * the path resolved from the server config.
   */
  injectContext = async () => {
    const skillsDir = await getSkillsDir();
    return injectSkillsDir(skillPrompt, skillsDir);
  };

  onReceive = async (message: IChatMessage) => {
    const { setTyping, plugins, showMessage } = this.context;
    // const text = message.content as string;
    // no plugin ,chat with GPT
    setTyping(true);

    if (!message.content) {
      return;
    }

    // if (message.type == 'parts') {
    //   if (message.files.some(p => p.name.includes('xlsx') || p.name.includes('xls'))) {

    //     const { type, files } = message;
    //     if (type == 'parts') {
    //       window.INPUT_EXCEL_FILE = files[0];
    //     }

    //     if (!this.initialize) {
    //       const toolMsg = showMessage(i18n.t('python:init_env', 'Initializing Python environment.Please wait a moment.'));
    //       await initEnv();
    //       toolMsg.succeeded(i18n.t('python:init_env_success', 'Python environment initialization completed.'));
    //       this.initialize = true;
    //     }
    //     if (this.memory.length == 0) {
    //       setTyping(true);
    //       await (this as any).showSheetInfo(message);
    //       return;
    //     }
    //   }
    // }
    // else if (window.INPUT_EXCEL_FILE) {
    //   // 判断 file 是否是xlsx文件
    //   const file = window.INPUT_EXCEL_FILE as File;

    //   if (file.name.includes('xlsx') || file.name.includes('xls')) {
    //     if (this.memory.length == 0) {
    //       setTyping(true);
    //       await (this as any).showSheetInfo(message);
    //       return;
    //     }
    //   }

    // }

    return await super.onReceive(message);
  };
}

const start = new Start(dataRangeAnalyzeMixin);

// Pre-resolve the skills directory at startup so the first call to
// injectContext doesn't have to wait on the network (value is cached).
void getSkillsDir();

export default start;
