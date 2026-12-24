
import { extractFrontMatter, removeFrontMatter } from "chat-list/utils/mark";


export const skillList = async (): Promise<{ name: string, description: string, instruction: string }[]> => {
    return import('./skills-vsto').then((module) => {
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