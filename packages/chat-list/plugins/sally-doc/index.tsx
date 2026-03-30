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
// import docApi from '@api/doc';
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
    // const { appendMsg, setPlugins, plugins } = this.context;

    // // const result = extractToolJsonDataFromMd(mark);
    // // console.log(result)
    // if (item.code == 'test1') {
    //   appendMsg(this.buildChatMessage(mark, 'text'))
    //   await docApi.insertText(mark)
    // } else if (item.code == 'test2') {
    //   const parts: string[] = mark.split('\n\n');
    //   for (let i = 0; i < parts.length; i++) {
    //     const part = parts[i];
    //     await docApi.insertText(part)
    //   }

    // }
    // const result = await skillList();
    // console.log(result);

    // if (item.code == 'readOoxml') {
    //   docApi.readOoxml({
    //     // view_range: [0, 100],
    //     include_line_numbers: true,
    //     // return_metadata: true,
    //     // around_keyword: "",
    //     // context_lines: 3
    //   })
    // } else if (item.code == 'ooxmlReplace') {
    //   docApi.ooxmlReplace(
    //     {
    //       "old_str": "    <w:p w14:paraId=\"5FD63410\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\"/>",
    //       "new_str": "    <w:p w14:paraId=\"5FD63410\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\"/>\n    <w:p w14:paraId=\"AAAA1111\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\" w:rsidP=\"00B64BA7\"><w:pPr><w:jc w:val=\"center\"/><w:rPr><w:b/><w:sz w:val=\"32\"/><w:szCs w:val=\"32\"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:hint=\"eastAsia\"/><w:b/><w:sz w:val=\"32\"/><w:szCs w:val=\"32\"/></w:rPr><w:t>春望</w:t></w:r></w:p>\n    <w:p w14:paraId=\"AAAA1112\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\" w:rsidP=\"00B64BA7\"><w:pPr><w:jc w:val=\"center\"/></w:pPr><w:r><w:rPr><w:rFonts w:hint=\"eastAsia\"/></w:rPr><w:t>【唐】杜甫</w:t></w:r></w:p>\n    <w:p w14:paraId=\"AAAA1113\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\" w:rsidP=\"00B64BA7\"><w:pPr><w:jc w:val=\"center\"/></w:pPr><w:r><w:rPr><w:rFonts w:hint=\"eastAsia\"/></w:rPr><w:t>国破山河在，城春草木深。</w:t></w:r></w:p>\n    <w:p w14:paraId=\"AAAA1114\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\" w:rsidP=\"00B64BA7\"><w:pPr><w:jc w:val=\"center\"/></w:pPr><w:r><w:rPr><w:rFonts w:hint=\"eastAsia\"/></w:rPr><w:t>感时花溅泪，恨别鸟惊心。</w:t></w:r></w:p>\n    <w:p w14:paraId=\"AAAA1115\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\" w:rsidP=\"00B64BA7\"><w:pPr><w:jc w:val=\"center\"/></w:pPr><w:r><w:rPr><w:rFonts w:hint=\"eastAsia\"/></w:rPr><w:t>烽火连三月，家书抵万金。</w:t></w:r></w:p>\n    <w:p w14:paraId=\"AAAA1116\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\" w:rsidP=\"00B64BA7\"><w:pPr><w:jc w:val=\"center\"/></w:pPr><w:r><w:rPr><w:rFonts w:hint=\"eastAsia\"/></w:rPr><w:t>白头搔更短，浑欲不胜簪。</w:t></w:r></w:p>\n    <w:p w14:paraId=\"AAAA1117\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\" w:rsidP=\"00B64BA7\"><w:pPr><w:spacing w:before=\"240\" w:after=\"240\"/></w:pPr><w:r><w:rPr><w:rFonts w:hint=\"eastAsia\"/></w:rPr><w:t>赏析：这首诗描绘了春天长安城的景象，表达了诗人对国家命运的忧虑和对家人的思念之情。</w:t></w:r></w:p>\n    <w:p w14:paraId=\"5FD63411\" w14:textId=\"77777777\" w:rsidR=\"00B64BA7\" w:rsidRDefault=\"00B64BA7\"/>"
    //     }
    //   )
    // } else if (item.code == 'getDocumentMap') {
    //   getOoxmlMap({
    //     keywords: ["前无古人的海上力量"]
    //   })
    // }
    // if (item.code == 'readOoxml') {
    //   const fullContent = await docApi.getDocumentContent();
    //   console.log(fullContent)
    // } else {
    //   // await docApi.executeCommands(
    //   //   [
    //   //     {
    //   //       action: "apply_style",
    //   //       "anchor": "§151",
    //   //       role: 'h1',
    //   //       props: {
    //   //         fontFamily: 'Arial',
    //   //         bold: false,
    //   //         fontSize: 11,
    //   //       }
    //   //     }
    //   //   ]
    //   // )
    //   await docApi.executeCommands(
    //     [
    //       { action: "replace_text", "anchor": "§22", "new_text": "**支付周期：** 季付" },
    //       { action: "replace_text", "anchor": "§23", "new_text": "**支付日期：** 每季度首月5日前支付" },
    //       { action: "replace_text", "anchor": "§24", "new_text": "**支付方式：**银行转账" },
    //       { action: "replace_text", "anchor": "§25", "new_text": "**收款账户：**中国工商银行 6222 0210 0100 1234 567 户名：张三" }
    //     ]
    //   )
    // }

  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = ['get_document_map', 'read_document', 'insert_after', 'search', 'get_page_content', 'open_drawio', 'append_text_chunk', 'commit_text_insert', 'execute_commands', 'get_comments', 'reply_to_comments', 'code_interpreter', 'delete_element', 'replace_cell', 'apply_style', 'get_style', 'add_comment', 'replace_text'];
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
