import { IChatMessage } from 'types/message';
import taskPlanPrompt from './promps/task-plan.md';
import { extractJsonDataFromMd, template } from 'chat-list/utils';
import { IChatPlugin } from 'chat-list/types/plugin';


export const buildPrompt = (user_requirement: string, plugins: IChatPlugin[]) => {
    const agents_list = plugins.map((plg, index) => {
        return `${index + 1}. ${plg.name} ${plg.description}\n`
    })
    return template(taskPlanPrompt, {
        user_requirement,
        agents_list
    })
}

export const buildMainMessages = async (messages: IChatMessage[], input: string, plugins: IChatPlugin[]) => {
    const context = {
        role: 'system',
        content: buildPrompt(input, plugins)
    }

    return [
        context,
        ...messages,
        {
            role: 'user',
            content: input
        }
    ]
}

export const parseNextTask = (content: string) => {
    const tasks = extractJsonDataFromMd(content)
    if (!tasks) {
        return null
    }
    if (tasks.length > 0)
        return tasks[0];
    return null;
}