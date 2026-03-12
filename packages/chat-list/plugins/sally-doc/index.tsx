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
      // {
      //   code: 'ooxmlReplace',
      //   name: 'ooxmlReplace'
      // },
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
    //   docApi.executeCommands(
    //   //   [
    //   //   { "action": "replace_text", "anchor": "§19", "new_text": "测试" },
    //   //   { "action": "delete", "anchor": "§21" },
    //   //   { "action": "insert_after", "anchor": "§25", "text": "阿打发打发",style:'P' },
    //   //   { "action": "replace_cell", "anchor": "§22-R4", "col": 2, "new_text": "5600" },
    //   //   { "action": "replace_cell", "anchor": "§22-R5", "col": 2, "new_text": "9000" },
    //   //   // { "action": "replace_cell", "anchor": "§22-R6", "col": 2, "new_text": "2400" },
    //   //   // { "action": "replace_cell", "anchor": "§22-R7", "col": 2, "new_text": "6000" },
    //   //   // { "action": "replace_cell", "anchor": "§22-R8", "col": 2, "new_text": "7000" }
    //   // ]
    //   [{"action": "replace_text", "anchor": "§10", "new_text": "余弦相似度在自然语言处理、信息检索和推荐系统等领域被广泛应用，其核心优势在于对向量的绝对大小不敏感，仅关注方向上的差异。这一特性使得余弦相似度特别适用于处理高维稀疏数据的相似性度量问题，例如在文本分析中常见的词袋模型表示。\n\n在自然语言处理领域，余弦相似度常用于文本相似度计算、文档聚类和主题建模等任务。由于文本向量通常具有极高的维度（数千到数万维）且大部分维度值为零（稀疏性），余弦相似度能够有效捕捉文本之间的语义相似性，而不受文档长度差异的影响。例如，在文档检索系统中，查询向量与文档库中所有文档向量的余弦相似度可以作为相关性排序的重要依据。\n\n在信息检索系统中，余弦相似度是向量空间模型的核心组成部分。该模型将查询和文档都表示为高维空间中的向量，通过计算它们之间的余弦相似度来衡量相关性。这种方法的优势在于能够处理复杂的语义关系，并且对文档长度具有鲁棒性——长文档和短文档在方向相似时可以获得相近的相似度得分。\n\n在推荐系统领域，余弦相似度常用于协同过滤算法中的用户相似度或物品相似度计算。当用户行为数据（如评分、点击、购买记录）被表示为稀疏向量时，余弦相似度能够有效识别具有相似偏好的用户群体或相似属性的物品集合。例如，在基于用户的协同过滤中，通过计算目标用户与其他用户的余弦相似度，可以找到最相似的邻居用户，进而基于邻居的偏好进行推荐。\n\n余弦相似度的数学特性也使其在实际应用中具有显著优势：首先，它满足对称性（sim(a,b)=sim(b,a)），这符合直觉上的相似性概念；其次，取值范围固定在[-1,1]之间，便于标准化和比较；最后，计算相对高效，尤其对于稀疏向量，可以通过只计算非零维度来优化性能。\n\n然而，余弦相似度也存在一些局限性。它完全忽略了向量的模长信息，这在某些场景下可能不合适——例如，在需要考虑数量级差异的应用中。此外，对于非欧几里得空间的数据分布，余弦相似度可能无法准确反映真实的相似性关系。尽管如此，由于其简单性、高效性和对稀疏数据的良好适应性，余弦相似度仍然是众多机器学习应用中首选的相似性度量方法之一。"}]
    //   )
    // }

  };
  onSend = (input: IChatMessage) => {
    // 用户发送的消息，拦截，自定义一些操作
    return input;
  };
  tools: any[] = ['search', 'get_page_content', 'open_drawio', 'insert_text', 'get_document_map', 'read_document', 'append_text_chunk', 'commit_text_insert', 'execute_commands','get_comments','reply_to_comments', 'code_interpreter'];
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
