
import { extractFrontMatter, removeFrontMatter } from "chat-list/utils/mark";


export const skillList = async (): Promise<{ name: string, description: string, instruction: string }[]> => {
    const [commonSkills, wpsSkills] = await Promise.all([
        import('./skills'),
        import('./wps')
    ]);

    const allSkills = { ...commonSkills.default, ...wpsSkills.default };

    return Object.keys(allSkills).map((key) => {
        const { name, description } = extractFrontMatter(allSkills[key]);
        const instruction = removeFrontMatter(allSkills[key]);
        return {
            name: name,
            description: description,
            instruction: instruction
        }
    });
}

export default skillList;