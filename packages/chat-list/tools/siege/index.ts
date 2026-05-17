
import { ChatState, ITool } from "chat-list/types/plugin";
import { snakeToWords } from "chat-list/utils";
import { parseCommand } from "./parser";
import { handleToolCommand } from "./tool";
import { handleSkillCommand } from "./skill";
import { handleTaskCommand } from "./task";
import { handleMemoryCommand } from "./memory";

export const siegeTool: ITool = {
    name: "siege",
    displayName: "Siege Meta-Management",
    description: `Execute management commands for tools, skills, tasks, and memory.
Syntax:
- tool <search|install|uninstall> <query|name>
- skill <search|install|uninstall> <query|name>
- task <create|update|list> [description|id status summary]
- memory <store|retrieve|list|delete> <content|query|page [limit]|indexOrId>
- help [command]`,
    parameters: {
        type: "object",
        properties: {
            command: {
                type: "string",
                description: "The management command to execute."
            }
        },
        required: ["command"]
    },
    formatDisplayName: (args: any) => {
        try {
            const parsed = parseCommand(args.command);
            const typeWord = snakeToWords(parsed.type);
            const actionWord = snakeToWords(parsed.action);
            
            if (parsed.args.length > 0) {
                const targetWord = snakeToWords(parsed.args[0]);
                return `${actionWord} ${typeWord}: ${targetWord}`;
            }
            return `${actionWord} ${typeWord}`;
        } catch {
            return snakeToWords(args.command);
        }
    },
    func: async ({ command, context, plugin }: { command: string, context: ChatState, plugin: any }) => {
        const parsed = parseCommand(command);
        const dynamicTools = plugin?.dynamicTools || [];

        switch (parsed.type) {
            case 'tool': {
                const { result, newDynamicTools } = await handleToolCommand(parsed.action, parsed.args, context, dynamicTools);
                if (newDynamicTools && plugin) {
                    plugin.dynamicTools = newDynamicTools;
                }
                return result;
            }
            case 'skill': {
                const { result, instruction } = await handleSkillCommand(parsed.action, parsed.args, context);
                if (parsed.action === 'install' && instruction && plugin) {
                    const name = parsed.args[0];
                    const existing = plugin.dynamicSkills.find((s: any) => s.name === name);
                    if (!existing) {
                        plugin.dynamicSkills = [...plugin.dynamicSkills, { name, instruction }];
                    }
                } else if (parsed.action === 'uninstall' && plugin) {
                    const name = parsed.args[0];
                    plugin.dynamicSkills = plugin.dynamicSkills.filter((s: any) => s.name !== name);
                }
                return result;
            }
            case 'task':
                return await handleTaskCommand(parsed.action, parsed.args, context);
            case 'memory':
                return await handleMemoryCommand(parsed.action, parsed.args);
            case 'help':
                return `Siege Help:
Use this tool to manage your environment.
Commands:
- tool: Manage business tools (search, install, uninstall)
- skill: Manage specialized skills (search, install, uninstall)
- task: Track multi-step operations (create, update, list)
  Status: pending, running, completed, failed
- memory: Persistent info storage (store, retrieve, list, delete)`;
            default:
                return `Unknown command type: ${parsed.type}. Try "help".`;
        }
    }
};

export default siegeTool;
