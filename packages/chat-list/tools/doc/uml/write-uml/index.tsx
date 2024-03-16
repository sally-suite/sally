



import { ChatState, ITool } from 'chat-list/types/plugin';
import description from './description.md'
import { buildChatMessage } from 'chat-list/utils';


export const main: ITool['func'] = async ({ uml_code, context }: { uml_code: string, context: ChatState }): Promise<any> => {
    // const result = await chatByPrompt(description, requirement)
    // return result.content;
    const { appendMsg } = context;
    console.log(uml_code)
    appendMsg(buildChatMessage("```plantuml\n" + uml_code + "\n```", 'text'))
    return "```plantuml\n" + uml_code + "\n```";
}

export default {
    "name": "write_uml",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "uml_code": {
                "type": "string",
                "description": `UML Diagrams code using PlantUML`
            }
        },
        "required": [
            "uml_code"
        ]
    },
    func: main
} as unknown as ITool;