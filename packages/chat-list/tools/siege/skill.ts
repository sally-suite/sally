
import { ChatState } from 'chat-list/types/plugin';
import { skillList } from 'chat-list/skills';
import { deleteUserSkill } from 'chat-list/service/skill';
import { removeSkill } from 'chat-list/service/user-skill';
import { skillCache } from 'chat-list/service/skill-cache';
import api from '@api/index';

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
        if (results.length > 0) {
            return {
                result: 'Available skills:\n' + results.map(s => `- ${s.name}: ${s.description}`).join('\n')
            };
        }
        // Fallback to SkillHub remote search
        try {
            const data = await api.skillhubSearch({ keyword: query });
            const remoteResults = data?.results ?? [];
            if (remoteResults.length === 0) return { result: 'No skills found matching your query.' };
            return {
                result: 'Available skills from SkillHub:\n' + remoteResults.map((s: { slug: string; name: string; description: string }) => `- ${s.slug}: ${s.name} - ${s.description}`).join('\n')
            };
        } catch {
            return { result: 'No skills found matching your query.' };
        }
    }

    if (action === 'install') {
        const name = args[0];
        const skill = skills.find(s => s.name === name);
        if (skill) {
            return {
                result: `Skill "${name}" installed. Its instructions have been added to your context.`,
                instruction: `### Skill: ${skill.name}\n\n${skill.instruction}`
            };
        }
        // Fallback to SkillHub remote install
        try {
            await new Promise<void>((resolve, reject) => {
                api.skillhubInstall(
                    { slug: name, dir: '.Sally/skills' },
                    {},
                    (done: boolean, line: string) => {
                        if (done) return;
                        try {
                            const evt = JSON.parse(line);
                            if (evt.type === 'done') {
                                resolve();
                            } else if (evt.type === 'error') {
                                reject(new Error(evt.data?.message || 'Install failed'));
                            }
                        } catch {
                            // ignore parse errors
                        }
                    },
                );
            });
            // Invalidate cache and re-fetch skill list to get the newly installed skill's instruction
            skillCache.invalidate(docType);
            const updatedSkills = await skillList(docType);
            const newSkill = updatedSkills.find(s => s.name === name);
            if (newSkill) {
                return {
                    result: `Skill "${name}" installed from SkillHub. Its instructions have been added to your context.`,
                    instruction: `### Skill: ${newSkill.name}\n\n${newSkill.instruction}`
                };
            }
            return { result: `Skill "${name}" installed from SkillHub, but could not find its instruction in the local list. Please try installing again.` };
        } catch (e: unknown) {
            const err = e as Error;
            return { result: `Skill "${name}" not found in local skills or SkillHub. ${err?.message || ''}` };
        }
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
