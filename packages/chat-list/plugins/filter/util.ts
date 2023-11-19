import { template } from 'chat-list/utils';
import systemFunction from './prompts/system-function.md';
import sheetApi from '@api/sheet'
import { LANGUAGE_MAP } from 'chat-list/data/translate/languages';
import { IMessageBody, ChatCompletionFunctions } from 'chat-list/types/chat';
import getFunctions from './prompts/functions'


export const buildFunctionModeMessages = async (requirements: string, data: string[][]) => {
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


export const buildHightlightFunctionMessage = async (input: string): Promise<{
  messages: IMessageBody[],
  functions: ChatCompletionFunctions[],
}> => {
  const functions: ChatCompletionFunctions[] = getFunctions();
  // const data = await sheetApi.getValues(3);
  // const prompt = template(systemFunction, {
  //   tableData: JSON.stringify(data)
  // })
  const context: IMessageBody[] = [
    // {
    //   role: 'system',
    //   content: `You will need to assist the user in generating functions to filter the data and analyse the colours that need to be highlighted.`
    // },
    {
      role: 'user',
      content: `Filter conditon: ${input}
      `
    }]

  const messages: IMessageBody[] = context;
  return {
    messages,
    functions
  }

}