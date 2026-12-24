
import { ITool } from "chat-list/types/plugin";

export const executeTool: ITool = {
    name: "execute_tool",
    displayName: "Running tool",
    description: "Execute a specific tool with provided parameters.",
    parameters: {
        type: "object",
        properties: {
            toolName: {
                type: "string",
                description: "The name of the tool to execute"
            },
            parameters: {
                type: "object",
                description: "The parameters to pass to the tool"
            }
        },
        required: ["toolName", "parameters"]
    },
    func: async ({ toolName, parameters, context, from, dataContext, ...rest }) => {
        const tools = context?.tools || [];
        const tool = tools.find(t => t.name === toolName);
        if (!tool) {
            return `Tool ${toolName} not found`;
        }
        try {
            return await tool.func({
                ...(parameters as any),
                context,
                ...rest
            });
        } catch (e: any) {
            return `Error running tool ${toolName}: ${e.message}`;
        }
    }
}

export default executeTool;
