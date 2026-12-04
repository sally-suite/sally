import { ITool } from "chat-list/types/plugin";
import { saveUserMemory } from "chat-list/service/memory";

export const updateUserProfileTool: ITool = {
    name: "update_user_profile",
    displayName: "Update User Profile",
    description: "Update the user's permanent personal profile, preferences, habits, or background (e.g., language, code style, framework preference). This profile is automatically loaded into your instructions on every request.",
    parameters: {
        type: "object",
        properties: {
            content: {
                type: "string",
                description: "The entire consolidated profile content or the new preference to merge/update."
            }
        },
        required: ["content"]
    },
    func: async ({ content }) => {
        await saveUserMemory({
            name: 'user_personal_profile',
            content: content as string,
            createdAt: new Date().toISOString()
        });
        return `User profile successfully updated.`;
    }
};

export default updateUserProfileTool;
