
import { buildTranslateFunctionMessage } from './translate-messages';
import { LANGUAGE_MAP } from 'chat-list/data/translate/languages';
import { translateSheetByGpt } from 'chat-list/service/translate';
import { ILangItem } from 'chat-list/types/translate';
import instruction from './prompts/instruction.md'
import { chat } from 'chat-list/service/message';


const checkInput = async (input: string) => {
  const { messages, tools } = await buildTranslateFunctionMessage(
    input
  );
  const result = await chat({
    messages,
    temperature: 0,
    tools,
  });
  const { tool_calls, content } = result;
  if (!tool_calls || tool_calls?.length <= 0) {
    return {
      content
    }
  }
  const function_call = tool_calls?.[0].function;
  return {
    content,
    function_call
  }
};

export const main = async (input: string) => {
  const res = await checkInput(input);
  if (res.function_call) {
    const args = JSON.parse(res.function_call.arguments);
    let lng: ILangItem;
    if (args.target) {
      lng = LANGUAGE_MAP.find((p) => p.value === args.target);
    }
    if (!lng) {
      lng = LANGUAGE_MAP.find((p) => p.text === args.target);
    }
    await translateSheetByGpt(lng.text, 'new-sheet')
  }
  return 'Task completed.'
}


main.meta = {
  name: 'translate',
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


export default main;
