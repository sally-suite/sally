import { ITool } from "chat-list/types/plugin";
import { saveSkill, getSkill } from "chat-list/service/user-skill";

const cache = new Map<string, { description: string, instruction: string }>();

export const saveAsSkill: ITool = {
    name: "save_as_skill",
    displayName: "Save as skill",
    description: "Capture and persist a reusable skill — a workflow, domain knowledge, a decision process, or a set of step-by-step instructions — so it can be reliably invoked in future conversations. Accepts long content via multi-chunk streaming (set is_last=false until the final chunk). Use this whenever the user says 'save this as a skill', 'remember how to do this', 'create a skill from this workflow', 'update a skill', or asks to make something reusable. If a skill with the same name already exists, it will be updated (upsert).",
    parameters: {
        type: "object",
        properties: {
            name: {
                type: "string",
                description: "Concise, unique identifier for this skill. Use kebab-case or snake_case (e.g. 'excel-report-formatting', 'onboarding-checklist'). Should reflect what the skill does, not how it is triggered. Avoid generic names like 'helper' or 'tool'."
            },
            description: {
                type: "string",
                description: "A one-to-three sentence summary covering: (1) what this skill enables Claude to do, and (2) the specific user phrases or contexts that should trigger it. This is the primary mechanism for skill discovery — write it to be slightly 'pushy': include both what it does AND when to use it, so Claude activates it proactively. Required on the first chunk."
            },
            instruction: {
                type: "string",
                description: "The skill body — use imperative phrasing, structured in Markdown with clear sections. Include: step-by-step workflow, expected input/output formats, edge cases, examples where helpful (Input → Output), and any constraints or warnings. Avoid vague prose; write as if instructing a capable but context-free assistant. Each chunk should be self-contained enough to read in sequence."
            },
            is_last: {
                type: "boolean",
                description: "Set to false when this is an intermediate chunk and more content follows. Set to true (or omit) on the final chunk to trigger save. Each intermediate chunk returns a confirmation before the next is sent."
            }
        },
        required: ["name", "instruction"]
    },
    func: async ({ name, description, instruction, is_last = true }) => {
        const skillName = name as string;
        const currentDescription = (description as string) || '';
        const currentInstruction = instruction as string;

        if (!is_last) {
            if (!cache.has(skillName)) {
                cache.set(skillName, { description: currentDescription, instruction: currentInstruction });
            } else {
                const entry = cache.get(skillName);
                if (currentDescription) {
                    entry.description = currentDescription;
                }
                entry.instruction += currentInstruction;
            }
            return `Chunk received for '${skillName}'. Please send the next part.`;
        } else {
            let finalDescription = currentDescription;
            let finalInstruction = currentInstruction;

            if (cache.has(skillName)) {
                const entry = cache.get(skillName);
                finalDescription = finalDescription || entry.description;
                finalInstruction = entry.instruction + currentInstruction;
                cache.delete(skillName);
            }

            const existing = await getSkill(skillName);

            await saveSkill({
                name: skillName,
                description: finalDescription,
                instruction: finalInstruction,
                createdAt: existing?.createdAt || new Date().toISOString()
            });

            return existing
                ? `Skill '${skillName}' has been updated successfully.`
                : `Skill '${skillName}' has been saved successfully. It is now available in your skill list.`;
        }
    }
};

export default saveAsSkill;

