
import { ChatState, ITool } from "chat-list/types/plugin";

export const getToolSchema: ITool = {
    name: "get_tool_schema",
    displayName: "Preparing tool",
    description: "Get the parameter definitions (schema) for the specified tools. Use this tool when you determine the tool you want to call. MAXIMUM 5 tools allowed at once. Only request the exact tools you immediately need.",
    parameters: {
        type: "object",
        properties: {
            tool_names: {
                type: "array",
                items: {
                    type: "string",
                    description: "The name of the tool to get configuration for"
                },
                description: "List of tool names to load. Max 5 items. Only include tools you are about to use."
            }
        },
        required: ["tool_names"]
    },
    func: async ({ tool_names, context }: { tool_names: string[], context: ChatState }) => {
        const tools = context?.tools || [];
        // const configs = (toolNames as string[]).map(name => {
        //     const tool = tools.find(t => t.name === name);
        //     if (!tool) return null;
        //     return {
        //         name: tool.name,
        //         description: tool.description,
        //         parameters: tool.parameters
        //     };
        // }).filter(Boolean);
        // return JSON.stringify(configs, null, 2);
        if (tools.length === 0) {
            return `No tools found in tool list.`;
        }
        if (!tool_names || tool_names.length === 0) {
            return `No tool names provided.`;
        }
        // check tool names
        const toolNames = tool_names as string[];
        // const toolNamesInList = tools.map(tool => tool.name);
        // const toolNamesNotInList = toolNames.filter(name => !toolNamesInList.includes(name));
        // if (toolNamesNotInList.length > 0) {
        //     return `Tools ${toolNamesNotInList.join(", ")} are not in tool list, check tool name is correct or it is a skill?`;
        // }
        return `Tools ${toolNames.join(", ")} are ready in tool list.`;
    }
}

export default getToolSchema;
