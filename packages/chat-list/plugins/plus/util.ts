import { ChatCompletionFunctions, IMessageBody } from 'chat-list/types/chat';
import getFunctions from './prompts/functions';


export const buildFunctionMessage = (input: string): {
  messages: IMessageBody[],
  functions: ChatCompletionFunctions[],
} => {
  const functions: ChatCompletionFunctions[] = getFunctions();

  const context: IMessageBody = {
    role: 'user',
    content: input
  }

  const messages: IMessageBody[] = [
    context
  ]
  return {
    messages,
    functions
  }

}