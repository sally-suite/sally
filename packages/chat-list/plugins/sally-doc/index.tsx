import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import React from 'react';
// import { capitalizeFirstLetter } from 'chat-list/utils';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import sallyPng from 'chat-list/assets/img/sally-32.png';
import CardIntroduce from 'chat-list/components/card-introduce';
import CardPrompts from 'chat-list/components/card-prompts';
import docApi from '@api/doc';
// import { getOoxmlMap } from 'chat-list/utils/ooxml-map'
// import mark from './mark.txt';
// import { extractToolJsonDataFromMd } from 'chat-list/utils';
// import introduction from './prompt/introduction.md'
// import { skillList } from 'chat-list/skills/';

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
    ];
  };
  onQuickReply = async (item: QuickReplyItem) => {
    const { appendMsg, setPlugins, plugins } = this.context;


    // if (item.code == 'readOoxml') {
    //   const fullContent = await docApi.getDocumentContent();
    //   console.log(fullContent)
    //   appendMsg(this.buildChatMessage(fullContent, 'text'))
    // } else {
    //   docApi.executeCommands([
    //     { "action": "replace_text", "anchor": "§19", "new_text": "测试" },
    //     { "action": "delete", "anchor": "§21" },
    //     { "action": "insert_after", "anchor": "§22", "text": "阿打发打发", style: 'P' },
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
    //   //{"operations": [{"anchor":"§7","new_text":"<del author=\"User\">\\(A\\)和\\(B\\)分别表示两个\\(n\\)维向量；</del><ins author=\"User\">\\(A\\) and \\(B\\) represent two \\(n\\)-dimensional vectors respectively;</ins>"},{"anchor":"§8","new_text":"<del author=\"User\">\\(A\\cdot B\\)表示向量\\(A\\)与\\(B\\)的点积（内积）；</del><ins author=\"User\">\\(A\\cdot B\\) represents the dot product (inner product) of vectors \\(A\\) and \\(B\\);</ins>"}], "auto_apply": true}
    //   const result = await docApi.executeCommands([{
    //     action: "replace_text",
    //     "anchor": "§1",
    //     "new_text": "<del author=\"User\">\\(A\\)</del><ins author=\"User\">\\(A\\) and \\(B\\) ;</ins>"
    //   },
    //     // {
    //     //   action: "replace_text",
    //     //   "anchor": "§2",
    //     //   "new_text": "<del author=\"User\">\\(A\\cdot B\\)表示向量\\(A\\)与\\(B\\)的点积（内积）；</del><ins author=\"User\">\\(A\\cdot B\\) represents the dot product (inner product) of vectors \\(A\\) and \\(B\\);</ins>"
    //     // }
    //   ]);
    //   appendMsg(this.buildChatMessage(JSON.stringify(result, null, 2), 'text'))
    // }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = ['get_document_map', 'read_document', 'insert_after', 'search', 'search_papers', 'get_page_content', 'open_drawio', 'append_text_chunk', 'commit_text_insert', 'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text', 'ensure_bookmark', 'create_slide'];
  agents: any[] = ['vision', 'uml', 'formula'];
  // injectContext = async () => {
  //   const text = await docApi.getSelectedText();
  //   if (text) {
  //     return `CONTEXT:\n\nI have selected the text within the triple quotes :\n"""\n${text}\n"""`
  //   }
  //   return "CONTEXT:\n\nI did't selected any text in document.";
  // }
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
