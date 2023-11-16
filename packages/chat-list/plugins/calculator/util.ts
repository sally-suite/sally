import { template } from 'chat-list/utils';
import systemFunction from './prompts/system-function.md';
import sheetApi from '@api/sheet'



export const buildFunctionModeMessages = async (requirements: string) => {
  const data = await sheetApi.getValues(3);
  const prompt = template(systemFunction, {
    requirements,
    tableData: JSON.stringify(data)
  })
  const context = {
    role: 'system',
    content: prompt
  }

  return [
    context, {
      role: 'user',
      content: requirements
    }
  ]
}

