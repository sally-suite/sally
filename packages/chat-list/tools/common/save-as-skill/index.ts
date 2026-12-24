import { ChatState, ITool } from "chat-list/types/plugin";
import { saveSkill, getSkill } from "chat-list/service/user-skill";

const cache = new Map<string, { displayName?: string, description: string, instruction: string }>();

export const saveAsSkill: ITool = {
    name: "save_as_skill",
    displayName: "Save as skill",
    formatDisplayName: (args: any) => {
        const skillName = args?.name;
        const isLast = args?.is_last ?? true;

        if (!skillName) {
            return "Save as skill";
        }

        if (!isLast) {
            return `Saving skill "${skillName}"…`;
        }

        return `Save as skill "${skillName}"`;
    },
    description: "Capture and persist a reusable skill — a workflow, domain knowledge, a decision process, or a set of step-by-step instructions — so it can be reliably invoked in future conversations. Accepts long content via multi-chunk streaming (set is_last=false until the final chunk). Use this whenever the user says 'save this as a skill', 'remember how to do this', 'create a skill from this workflow', 'update a skill', or asks to make something reusable. If a skill with the same name already exists, it will be updated (upsert).",
    parameters: {
        type: "object",
        properties: {
            name: {
                type: "string",
                description: "Concise, unique identifier for this skill. Use kebab-case or snake_case (e.g. 'excel-report-formatting', 'onboarding-checklist'). Should reflect what the skill does, not how it is triggered. Avoid generic names like 'helper' or 'tool'."
            },
            displayName: {
                type: "string",
                description: "Optional user-friendly name for this skill. If provided, it will be shown in the UI instead of the 'name' field. Can include spaces and capitalization (e.g. 'Excel Report Formatting', 'Onboarding Checklist'). If omitted, 'name' will be used as the display name."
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
    func: async ({ name, displayName = '', description, instruction, is_last = true, context }) => {
        const skillName = name as string;
        const currentDescription = (description as string) || '';
        const currentInstruction = instruction as string;
        const currentDisplayName = displayName as string;
        const { docType } = context as ChatState;
        if (!is_last) {
            if (!cache.has(skillName)) {
                cache.set(skillName, { displayName: currentDisplayName, description: currentDescription, instruction: currentInstruction });
            } else {
                const entry = cache.get(skillName) as any;
                if (currentDescription) {
                    entry.description = currentDescription;
                }
                if (currentDisplayName) {
                    entry.displayName = currentDisplayName;
                }
                entry.instruction += currentInstruction;
            }
            return `Chunk received for '${skillName}'. Please send the next part.`;
        } else {
            let finalDescription = currentDescription;
            let finalInstruction = currentInstruction;
            let finalDisplayName = currentDisplayName;
            if (cache.has(skillName)) {
                const entry = cache.get(skillName) as any;
                finalDescription = finalDescription || entry.description;
                finalInstruction = entry.instruction + currentInstruction;
                finalDisplayName = finalDisplayName || entry.displayName || "";
                cache.delete(skillName);
            }

            const existing = await getSkill(skillName);

            await saveSkill({
                type: docType,
                name: skillName,
                displayName: finalDisplayName || undefined,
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

