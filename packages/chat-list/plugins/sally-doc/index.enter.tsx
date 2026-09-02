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
import { buildChatMessage } from 'chat-list/utils';

// import docApi from '@api/doc';
// import mark from './mark.txt';
// import introduction from './prompt/introduction.md'
// import docApi from '@api/doc';
// import runAlignmentTest, { listAllParagraphs } from './anchor-wps';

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
      xlsx: false,
    },
    maxSize: 20 * 1014 * 1024,
    maxFiles: 5,
    multiple: false,
  };

  quickReplies = () => {
    return [
      // {
      //   code: 'readOoxml',
      //   name: 'readOoxml'
      // },
      // // {
      // //   code: 'ooxmlReplace',
      // //   name: 'ooxmlReplace'
      // // },
      // {
      //   code: 'getDocumentMap',
      //   name: 'getDocumentMap'
      // }
      // {
      //   code: 'getDocumentMap',
      //   name: 'getDocumentMap'
      // },
      // {
      //   code: 'insert',
      //   name: 'insert'
      // }, {
      //   code: 'list',
      //   name: 'list'
      // }
    ];
  };
  onQuickReply = async (item: QuickReplyItem) => {
    // const { appendMsg, setPlugins, plugins } = this.context;


    // if (item.code == 'readOoxml') {
    //   const fullContent = await docApi.getDocumentContent();
    //   console.log(fullContent)
    //   appendMsg(this.buildChatMessage(fullContent,'text'))
    // } else {
    //   docApi.executeCommands([
    //     { "action": "replace_text", "anchor": "§19", "new_text": "测试" },
    //     { "action": "delete", "anchor": "§21" },
    //     { "action": "insert_after", "anchor": "§22", "text": "阿打发打发",style:'P' },
    //     { "action": "replace_cell", "anchor": "§82-R4", "col": 2, "new_text": "5600" },
    //     { "action": "replace_cell", "anchor": "§82-R5", "col": 2, "new_text": "9000" },
    //     // { "action": "replace_cell", "anchor": "§22-R6", "col": 2, "new_text": "2400" },
    //     // { "action": "replace_cell", "anchor": "§22-R7", "col": 2, "new_text": "6000" },
    //     // { "action": "replace_cell", "anchor": "§22-R8", "col": 2, "new_text": "7000" }
    //   ]
    //   )
    // }
    // if (item.code == 'readOoxml') {
    //   const result = await docApi.executeCommands([
    //     {
    //       action: 'get_style' as const,
    //       anchor: '§1',
    //     }
    //   ]);
    //   appendMsg(this.buildChatMessage(JSON.stringify(result, null, 2), 'text'))
    // } else {
    //   const result = await docApi.executeCommands([
    //     {
    //       action: 'apply_style' as const,
    //       anchor: '§1',
    //       role: "body",
    //       props: {
    //         lineSpacing: 1.5,
    //       }
    //     },
    //     {
    //       action: 'apply_style' as const,
    //       anchor: '§2',
    //       role: "body",
    //       props: {
    //         lineSpacing: 2,
    //       }
    //     }
    //   ]);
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
    // } else {
    //   await listAllParagraphs();
    // }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  //tools: any[] = ['get_document_map', 'read_document', 'insert_element', 'search', 'get_page_content',  'append_text_chunk', 'commit_text_insert',  'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text', 'ensure_bookmark'];
  tools: any[] = ['get_document_map', 'read_document', 'insert_element', 'search', 'get_page_content', 'append_text_chunk', 'commit_text_insert', 'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text', 'ensure_bookmark', 'add_cross_ref', 'insert_page_break', 'set_page_layout', 'create_slide', 'insert_toc', 'run_cli', 'wiki', 'python_interpreter', 'analyze_image'];
  agents: any[] = ['vision', 'uml', 'formula'];
  // injectContext = async () => {
  //   const text = await docApi.getSelectedText();
  //   if (text) {
  //     return `CONTEXT:\n\nI have selected the text within the triple quotes :\n"""\n${text}\n"""`
  //   }
  //   return "CONTEXT:\n\nI did't selected any text in document.";
  // }
  // onLoad = () => {
  //   const { appendMsg, messages } = this.context;
  //   if (messages.length > 0) {
  //     return;
  //   }

  //   appendMsg(buildChatMessage(
  //     (
  //       <div>
  //         <CardIntroduce />
  //         <CardPrompts />
  //         <CardSkills />
  //       </div>
  //     ),
  //     'card','assistant'
  //   ))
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
