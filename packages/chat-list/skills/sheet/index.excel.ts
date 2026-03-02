
import { ITool } from "chat-list/types/plugin";
import { extractFrontMatter, removeFrontMatter } from "chat-list/utils/mark";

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
        const list = await skillList();
        const skill = list.find((item) => item.name === skill_name);
        if (!skill) {
            return 'skill not found';
        }
        return skill.instruction;
    }
}

export const skillList = async (): Promise<{ name: string, description: string, instruction: string }[]> => {
    return import('./skills-excel').then((module) => {
        return Object.keys(module.default).map((key) => {
            const { name, description } = extractFrontMatter(module.default[key]);
            const instruction = removeFrontMatter(module.default[key]);
            return {
                name: name,
                description: description,
                instruction: instruction
            }
        });
    });
}

export default skillList;