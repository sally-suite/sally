
import { ITool } from "chat-list/types/plugin";

export const getToolSchema: ITool = {
    name: "get_tool_schema",
    displayName: "Preparing tool",
    description: "Get the parameter definitions (schema) for the specified tools. Use this tool when you determine the tool you want to call.",
    parameters: {
        type: "object",
        properties: {
            tool_names: {
                type: "array",
                items: {
                    type: "string",
                    description: "The name of the tool to get configuration for"
                },
                description: "List of tool names"
            }
        },
        required: ["tool_names"]
    },
    func: async ({ tool_names, context }) => {
        // const tools = context?.tools || [];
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
        return `Tools ${(tool_names as string[]).join(", ")} are ready in tool list.`;
    }
}

export default getToolSchema;
