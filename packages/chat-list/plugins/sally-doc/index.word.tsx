import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import React from 'react';
// import { capitalizeFirstLetter } from 'chat-list/utils';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce';
import CardPrompts from 'chat-list/components/card-prompts';
import CardSkills from 'chat-list/components/card-skills';
import ContextChat from 'chat-list/components/context-chat';
// import { siegeTool } from 'chat-list/tools/siege';
// import main from './slide-data-code';
// import { getOoxmlMap } from 'chat-list/utils/ooxml-map'
// import mark from './mark.txt';
// import { extractToolJsonDataFromMd } from 'chat-list/utils';
// import introduction from './prompt/introduction.md'
// import { skillList } from 'chat-list/skills/';
// import DrawIo from 'chat-list/components/card-drawio'
// import { update, getMap, getNodeOoxml } from './ooxml';
// import docApi from '@api/doc';
// import runAlignmentTest from './anchor';
export class Sally extends ChatPluginBase implements IChatPlugin {
  name = 'Sally';
  icon = sallyPng;
  // model = null;
  action = "sally";
  placeholder = i18n.t('doc.agent.sally.placeholder', 'Input your message...');;
  description = "Your AI Assistant, powered by GPT.";
  // introduce = i18n.t('doc.wellcome_message', `Hi! I'm Sally,How can I assist you today?`);
  // introduce = i18n.t('prompt:doc_introduction', "Hi! I'm Sally,How can I assist you today?");
  introduce = () => {
    return (
      <>
        <CardIntroduce />
        <CardPrompts />
        <CardSkills />
      </>
    )
  };
  instruction = instruction;
  fileConfig = {
    accept: {
      text: true,
      image: true,
      xlsx: true,
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: true,
  };

  quickReplies = () => {
    return [
      // {
      //   code: 'update',
      //   name: 'update'
      // },
      // {
      //   code: 'getMap',
      //   name: 'getMap'
      // },
      // {
      //   code: 'getNodeOoxml',
      //   name: 'getNodeOoxml'
      // },
      // {
      //   code: 'getDocumentMap',
      //   name: 'getDocumentMap'
      // },
      // {
      //   code: 'insert',
      //   name: 'insert'
      // }
    ];
  };
  onQuickReply = async (item: QuickReplyItem) => {
    const { appendMsg, setPlugins, plugins } = this.context;

    // if (item.code == 'update') {
    //   await update();
    // } else if (item.code == 'getMap') {
    //   await getMap();
    // } else if (item.code == 'getNodeOoxml') {
    //   await getNodeOoxml()
    // } else {

    // }
    // if (item.code === 'getDocumentMap') {
    //   const result = await docApi.getDocumentContent();
    //   console.log(result);
    //   await runAlignmentTest(result)
    // } else if (item.code === 'insert') {
    //   const result = await docApi.executeCommands?.([
    //     {
    //       action: 'insert_element' as const,
    //       anchor: '§59',
    //       style: "P",
    //       text: "测试",
    //       position: 'after',
    //     }
    //   ]);
    //   console.log(result);
    //   // const insertResult = await docApi.insertTextAtBookmark('test-bookmark', 'Hello from Sally!');
    //   // console.log('Insert Result:', insertResult);
    //   // appendMsg({
    //   //   type: 'text',
    //   //   content: `Insert Result: ${JSON.stringify(insertResult)}`,
    //   // });
    // }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  // tools: any[] = ['run_ooxml_code', 'find_replace_text', 'get_ooxml_map', 'read_ooxml', 'insert_ooxml', 'get_node_ooxml', 'code_interpreter'];
  tools: any[] = ['get_document_map', 'read_document', 'insert_element', 'search', 'get_page_content', 'append_text_chunk', 'commit_text_insert', 'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text', 'ensure_bookmark', 'add_cross_ref', 'insert_page_break', 'set_page_layout', 'create_slide', 'python_interpreter', 'insert_toc','analyze_image'];
  agents: any[] = ['vision', 'uml', 'formula'];
  // injectContext = async () => {
  //   const text = await docApi.getSelectedText();
  //   if (text) {
  //     return `CONTEXT:\n\nI have selected the text within the triple quotes :\n"""\n${text}\n"""`
  //   }
  //   return "CONTEXT:\n\nI did't selected any text in document.";
  // }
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
}

export default new Sally();
