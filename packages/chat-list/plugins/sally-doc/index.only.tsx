import { QuickReplyItem } from 'chat-list/types/message';
import { ChatPluginBase, DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import React from 'react';
// import { capitalizeFirstLetter } from 'chat-list/utils';
import i18n from 'chat-list/locales/i18n';
import instruction from './prompt/instruction.md';
import replaceRich from './test/replace-rich.md';
import insertRich from './test/insert-rich.md';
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
import runAlignmentTest from './anchor';
import { getDocMap } from 'chat-list/utils/ooxml-reader';

import docApi from '@api/doc';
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
      //   code: 'replace_text',
      //   name: 'Test: replace_text'
      // },
      // {
      //   code: 'apply_style',
      //   name: 'Test: apply_style'
      // },
      // {
      //   code: 'insert_element',
      //   name: 'Test: insert_element'
      // },
      // {
      //   code: 'delete',
      //   name: 'Test: delete'
      // },
      // {
      //   code: 'add_comment',
      //   name: 'Test: add_comment'
      // },
      // {
      //   code: 'get_style',
      //   name: 'Test: get_style'
      // },
      // {
      //   code: 'insert_page_break',
      //   name: 'Test: insert_page_break'
      // },
      // {
      //   code: 'replace_cell',
      //   name: 'Test: replace_cell'
      // },
      // {
      //   code: 'alignment_test',
      //   name: 'Test: alignment_test'
      // }
    ];
  };
  onQuickReply = async (item: QuickReplyItem) => {
    const { appendMsg, setPlugins, plugins } = this.context;

    // 功能测试按钮，通过 code 区分不同操作
    if (item.code && item.code.startsWith('replace_text')) {
      const result1 = await docApi.getDocumentContent();
      console.log(result1);
      const result = await docApi.executeCommands([
        { action: 'replace_text', anchor: '§3', new_text: insertRich }
      ]);
      console.log('[replace_text]', result);
      return;
    }
    if (item.code && item.code === 'apply_style') {
      const result = await docApi.executeCommands([
        {
          action: 'apply_style',
          anchor: '§2',
          role: 'body',
          props: {
            "alignment": "start",
            "spaceBefore": 0,
            "spaceAfter": 10,
            "lineSpacing": 1.15,
            "firstLineIndent": 24,
            "keepWithNext": false,
            "pageBreakBefore": false,
            "contextualSpacing": false,
            "fontSize": 12,
            "fontFamily": "DejaVu Sans",
            "italic": true,
            "color": "#FF0000"
          }
        }
      ]);
      console.log('[apply_style]', result);
      return;
    }
    if (item.code && item.code === 'insert_element') {
      const result = await docApi.executeCommands([
        { action: 'insert_element', anchor: '§3', style: 'P', text: insertRich, position: 'after' }
      ]);
      console.log('[insert_element]', result);
      return;
    }
    if (item.code && item.code === 'delete') {
      const result = await docApi.executeCommands([
        { action: 'delete', anchor: '§1' }
      ]);
      console.log('[delete]', result);
      return;
    }
    if (item.code && item.code === 'add_comment') {
      const result = await docApi.executeCommands([
        { action: 'add_comment', anchor: '§1', text: '下面是一段包', comment: '这是一个测试评论' }
      ]);
      console.log('[add_comment]', result);
      return;
    }
    if (item.code && item.code === 'get_style') {
      const result = await docApi.executeCommands([
        { action: 'get_style', anchor: '§1' }
      ]);
      console.log('[get_style]', result);
      const result2 = await docApi.executeCommands([
        { action: 'get_style', anchor: '§2' }
      ]);
      console.log('[get_style]', result2);
      return;
    }
    if (item.code && item.code === 'insert_page_break') {
      const result = await docApi.executeCommands([
        { action: 'insert_page_break', anchor: '§2', position: 'before' }
      ]);
      console.log('[insert_page_break]', result);
      return;
    }
    if (item.code && item.code === 'insert_toc') {
      const result = await docApi.executeCommands([
        { action: 'insert_toc', anchor: '§1', min_level: 1, max_level: 3, title: '目录' }
      ]);
      console.log('[insert_toc]', result);
      return;
    }
    if (item.code && item.code === 'replace_cell') {


      const result = await docApi.executeCommands([
        {
          action: 'replace_cell',
          "anchor": "T1-R0",
          "col": 1,
          "new_text": "2023年销量（辆）"
        },
        {
          action: 'replace_cell',
          "anchor": "T1-R1",
          "col": 1,
          "new_text": "9,495,000"
        },
        {
          action: 'replace_cell',
          "anchor": "T1-R2",
          "col": 1,
          "new_text": "约3,200,000"
        },
        {
          action: 'replace_cell',
          "anchor": "T1-R3",
          "col": 1,
          "new_text": "1,468,000"
        },
        {
          action: 'replace_cell',
          "anchor": "T1-R4",
          "col": 1,
          "new_text": "约140,000"
        },
        {
          action: 'replace_cell',
          "anchor": "T1-R5",
          "col": 1,
          "new_text": "约1,000,000"
        }
      ]);
      console.log('[replace_cell]', result);
      return;
    }
    if (item.code && item.code === 'alignment_test') {
      // const map = await getDocMap();
      // console.log(map);
      // 默认：锚点对齐测试
      const result = await docApi.getDocumentContent();
      console.log(result);
      runAlignmentTest(result);
    }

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
