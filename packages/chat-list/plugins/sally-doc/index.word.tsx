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
import CardSkills from 'chat-list/components/card-skills';
import { siegeTool } from 'chat-list/tools/siege';
// import main from './slide-data-code';
// import { getOoxmlMap } from 'chat-list/utils/ooxml-map'
// import mark from './mark.txt';
// import { extractToolJsonDataFromMd } from 'chat-list/utils';
// import introduction from './prompt/introduction.md'
// import { skillList } from 'chat-list/skills/';
// import DrawIo from 'chat-list/components/card-drawio'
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
      //   code: 'test-file',
      //   name: 'test'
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

    // const result = await docApi.executeCommands([{
    //   action: "insert_after",
    //   "anchor": "§1",
    //   "text": "<p>123</p><p></p><p>456</p><table style='width:400px' border='1'><tr><td>11</td><td>22</td></tr><tr><td>33</td><td>44</td></tr></table>",
    //   style: "P",
    // },
    // {
    //   action: "replace_text",
    //   "anchor": "§2",
    //   "new_text": "<del author=\"User\">\\(A\\cdot B\\)表示向量\\(A\\)与\\(B\\)的点积（内积）；</del><ins author=\"User\">\\(A\\cdot B\\) represents the dot product (inner product) of vectors \\(A\\) and \\(B\\);</ins>"
    // }
    // ]);
    // appendMsg(this.buildChatMessage(<DrawIo></DrawIo>, 'card'))
    // await main();
    if (item.code == 'test-file') {
      const mockPlugin = { dynamicTools: [], dynamicSkills: [] };

      // Test file --map (list directory)
      // const mapResult = await siegeTool.func({
      //   command: 'file /余弦相似度的数学基础与理论分析.docx  --lines 37-39',
      //   context: this.context,
      //   plugin: mockPlugin,
      // });
      // console.log('file --map result:', mapResult);

      // Test file--grep
      // const grepResult = await siegeTool.func({
      //   command: 'file --grep 向量 /余弦相似度的数学基础与理论分析.docx',
      //   context: this.context,
      //   plugin: mockPlugin,
      // });
      // console.log('file --grep result:', grepResult);
    }
  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = ['get_document_map', 'read_document', 'insert_after', 'search', 'search_papers', 'get_page_content', 'append_text_chunk', 'commit_text_insert', 'get_comments', 'reply_to_comments', 'delete_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text', 'ensure_bookmark', 'insert_page_break', 'set_page_layout', 'create_slide', 'python_interpreter'];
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
