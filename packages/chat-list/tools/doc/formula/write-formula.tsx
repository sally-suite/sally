



import { ChatState, ITool } from 'chat-list/types/plugin';
import write_formula from './write_formula.md'
import { chatByPrompt } from 'chat-list/service/message';


export const main: ITool['func'] = async ({ requirement }: { requirement: string, context: ChatState }): Promise<any> => {
    const result = await chatByPrompt(write_formula, requirement)
    return result.content;
}

export default {
    "name": "write_formula",
    "description": write_formula,
    "parameters": {
        "type": "object",
        "properties": {
            "requirement": {
                "type": "string",
                "description": `Formulas that the user wants to generate`
            }
        },
        "required": [
            "requirement"
        ]
    },
    func: main
} as unknown as ITool;