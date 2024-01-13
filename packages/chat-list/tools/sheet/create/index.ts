
import sheet from '@api/sheet';
import systemPrompt from './prompts/prompt-v5.md'
import { arrayToMarkdownTable, extractJsonDataFromMd } from 'chat-list/utils';
import { chat } from 'chat-list/service/message';
// import second from 'tes'
import instruction from './prompts/instruction.md'

export const create = async (input: string) => {
  const { content } = await chat({
    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: input }],
  });

  const info = extractJsonDataFromMd(content as string);
  if (info && Array.isArray(info.data) && info.data.length > 0 && Array.isArray(info.data[0]) && info.data[0].length > 0) {
    const mark = arrayToMarkdownTable(info.data)

    await sheet.initSheet(info.tableName, info.data[0]);
    await sheet.setValues(info.data);
    return mark;
  }
  return content;
}

create.meta = {
  name: 'create',
  description: instruction,
  parameters: {
    "type": "object",
    "properties": {
      "content": {
        "type": "string",
        "description": `User input message`
      },
    },
    "required": ['content']
  }
}

export default create;