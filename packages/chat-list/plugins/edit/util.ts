import { buildChatMessage, template } from 'chat-list/utils';
import editDataPrompt from './prompts/edit-data.md'
import sheetApi from '@api/sheet'

export const extractJsonDataFromMd = (inputText: string) => {
  try {
    const result = JSON.parse(inputText);
    return result;
  } catch (err) {
    // Regular expression to extract JSON data
    const regex = /```.*\n([\s\S]+?)```/;
    const match = regex.exec(inputText);

    if (match && match[1]) {
      const jsonData = match[1];
      try {
        const jsonObject = JSON.parse(jsonData);
        return jsonObject;
      } catch (error) {
        console.error('Error parsing JSON:', error);
      }
    }
  }
  return;
}

export const buildEditMessages = async (input: string) => {
  const data = await sheetApi.getSheetDataInJson();
  const prompt = template(editDataPrompt, {
    input,
    tableData: JSON.stringify(data)
  })
  const context = {
    role: 'system',
    content: prompt
  }

  return [
    context, {
      role: 'user',
      content: input
    }
  ]
}

export const buildRangeConfirmMessage = (input: string) => {
  return buildChatMessage(`Hi, You have seleted range \`${input}\`, wait for a moment ,I will edit it for you.`)
}