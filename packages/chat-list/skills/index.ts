
import { ITool } from "chat-list/types/plugin";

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
        return 'skill instruction';
    }
}

export const skillList = async (): Promise<{ name: string, description: string }[]> => {
    return [];
}