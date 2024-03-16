



import { ChatState, ITool } from 'chat-list/types/plugin';
import description from './description.md'
import { buildChatMessage } from 'chat-list/utils';


export const main: ITool['func'] = async ({ uml_code, context }: { uml_code: string, context: ChatState }): Promise<any> => {
    // const result = await chatByPrompt(description, requirement)
    // return result.content;
    const { appendMsg } = context;
    appendMsg(buildChatMessage("```mermaid\n" + uml_code + "\n```", 'text'))
    return "```mermaid\n" + uml_code + "\n```";
}

export default {
    "name": "write_uml",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "uml_code": {
                "type": "string",
                "description": `UML Diagrams code using mermaid UML`
            }
        },
        "required": [
            "uml_code"
        ]
    },
    func: main
} as unknown as ITool;