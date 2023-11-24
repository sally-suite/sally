import { template } from 'chat-list/utils';
import systemFunction from './prompts/system-function.md';
import { getValues } from 'chat-list/service/sheet'


export const buildFunctionModeMessages = async (requirements: string) => {
  const data = await getValues(3);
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

