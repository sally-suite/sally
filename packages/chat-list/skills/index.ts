
import { DocType, ITool } from "chat-list/types/plugin";

export const getSkillInstruction: ITool = {
    name: "get_skill_instruction",
    displayName: "Preparing skill",
    description: "Get the skill instruction for the specified skill.",
    parameters: {
        type: "object",
        properties: {
            skill_name: {
                type: "string",
                description: "The name of the skill to get instruction for"
            }
        },
        required: ["skill_name"]
    },
    func: async ({ skill_name, context }) => {
        const { docType } = context;
        const list = await skillList(docType);
        const skill = list.find((item) => item.name === skill_name);
        if (!skill) {
            return 'skill not found';
        }
        return skill.instruction;
    }
}

export const skillList = async (docType: DocType): Promise<{ name: string, description: string , instruction: string }[]> => {
    if (docType === 'doc') {
        return import('./doc').then((module) => {
            return module.default();
        });
    } else if (docType === 'slide') {
        return import('./slide').then((module) => {
            return module.default();
        });
    } else if (docType === 'sheet') {
        return import('./sheet').then((module) => {
            return module.default();
        });
    }  
    return [];
}