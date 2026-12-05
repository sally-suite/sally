import { DocType, ITool } from "chat-list/types/plugin";
import { getSkills } from "chat-list/service/user-skill";

export const getSkillInstruction: ITool = {
    name: "get_skill_instruction",
    displayName: "Preparing skill",
    description: "Get the skill instruction for the specified skill(s).",
    parameters: {
        type: "object",
        properties: {
            skill_names: {
                type: "array",
                items: {
                    type: "string"
                },
                description: "The name(s) of the skill to get instruction for"
            }
        },
        required: ["skill_names"]
    },
    func: async ({ skill_names, skill_name, context }) => {
        const names: string[] = skill_names || (skill_name ? [skill_name] : []);
        const { docType } = context;
        const list = await skillList(docType);
        const results = names.map((name) => {
            const skill = list.find((item) => item.name === name);
            if (!skill) {
                return `Skill "${name}" not found.`;
            }
            return `### Skill: ${name}\n\n${skill.instruction}`;
        });
        return results.join('\n\n');
    }
}


export const skillList = async (docType: DocType): Promise<{ name: string, displayName?: string, description: string, instruction: string }[]> => {
    let builtInSkills: { name: string, displayName?: string, description: string, instruction: string }[] = [];
    const commonSkills = await import('./common').then((module) => {
        return module.default();
    });
    if (docType === 'doc') {
        builtInSkills = await import('./doc').then((module) => {
            return module.default();
        });
    } else if (docType === 'slide') {
        builtInSkills = await import('./slide').then((module) => {
            return module.default();
        });
    } else if (docType === 'sheet') {
        builtInSkills = await import('./sheet').then((module) => {
            return module.default();
        });
    }else if (docType === 'chat') {
        builtInSkills = await import('./chat').then((module) => {
            return module.default();
        });
        console.log(builtInSkills)
    }

    try {
        const userSkills = await getSkills(docType);
        return [...commonSkills, ...builtInSkills, ...userSkills];
    } catch (e) {
        console.error('Failed to load user skills', e);
        return builtInSkills;
    }
}