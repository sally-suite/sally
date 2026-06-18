
import { ChatState } from 'chat-list/types/plugin';
import { skillList } from 'chat-list/skills';
import { deleteUserSkill } from 'chat-list/service/history';
import { removeSkill } from 'chat-list/service/user-skill';

export const handleSkillCommand = async (action: string, args: string[], context: ChatState): Promise<{ result: string, instruction?: string }> => {
    const { docType = 'doc' } = context;
    const skills = await skillList(docType);

    if (action === 'search') {
        const query = args.join(' ').toLowerCase();
        console.log(skills)
        const results = skills.filter(s =>
            (s?.name && s?.name?.toLowerCase().includes(query)) ||
            (s?.description && s?.description?.toLowerCase().includes(query)) ||
            (s?.displayName && s?.displayName?.toLowerCase().includes(query))
        );
        if (results.length === 0) return { result: 'No skills found matching your query.' };
        return {
            result: 'Available skills:\n' + results.map(s => `- ${s.name}: ${s.description}`).join('\n')
        };
    }

    if (action === 'install') {
        const name = args[0];
        const skill = skills.find(s => s.name === name);
        if (!skill) return { result: `Skill "${name}" not found.` };

        return {
            result: `Skill "${name}" installed. Its instructions have been added to your context.`,
            instruction: `### Skill: ${skill.name}\n\n${skill.instruction}`
        };
    }

    if (action === 'uninstall') {
        const name = args[0];
        return { result: `Skill "${name}" uninstalled (context cleared).` };
    }

    if (action === 'delete') {
        const name = args[0];
        if (!name) return { result: 'Please provide the skill name to delete.' };
        await deleteUserSkill(name);
        await removeSkill(name);
        return { result: `Skill "${name}" has been deleted permanently.` };
    }

    return { result: `Unknown skill action: ${action}. Available: search, install, uninstall, delete.` };
};
