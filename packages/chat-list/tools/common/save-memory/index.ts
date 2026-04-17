import { ITool } from "chat-list/types/plugin";
import { saveMemory } from "chat-list/service/user-memory";

export const saveMemoryTool: ITool = {
    name: "save_memory",
    displayName: "Save memory",
    description: "Save or update collective long-term personal facts, preferences, or background about the user.",
    parameters: {
        type: "object",
        properties: {
            content: {
                type: "string",
                description: "The fact or preference to remember (e.g., 'User prefers Python for data analysis')."
            }
        },
        required: ["content"]
    },
    func: async ({ content }) => {
        await saveMemory({
            name: 'user_personal_profile',
            content: content as string,
            createdAt: new Date().toISOString()
        });
        return `Memory successfully updated.`;
    }
};

export default saveMemoryTool;
