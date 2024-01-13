import genFormulaPrompt from './prompts/gen-formula.v1.md'
import { chatByPrompt } from 'chat-list/service/message';
import instruction from './prompts/instruction.md'
export const func = async (input: string) => {

  const { content } = await chatByPrompt(genFormulaPrompt, input);
  // this.context.appendMsg(this.buildChatMessage(content));
  return content;

}

func.meta = {
  name: 'function',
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
export default func;