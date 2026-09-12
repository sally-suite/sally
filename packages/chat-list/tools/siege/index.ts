
import { ChatState, ITool } from "chat-list/types/plugin";
import { snakeToWords } from "chat-list/utils";
import { parseCommand } from "./parser";
import { handleToolCommand } from "./tool";
import { handleSkillCommand } from "./skill";
import { handleTaskCommand } from "./task";
import { handleMemoryCommand } from "./memory";
import { handleFileCommand, formatFileDisplayName } from "./file";
import { handleSessionCommand, formatSessionDisplayName } from "./session";

export const siegeTool: ITool = {
    name: "siege",
    displayName: "Siege Meta-Management",
    description: `Execute management commands for tools, skills, tasks, memory, files, and sessions.
Syntax:
- tool <search|install|uninstall> <query|name>
- skill <search|install|uninstall|delete> <query|name>
- task <create|update|list> [description|id status summary]
- file <read|map|grep> [path|pattern] [--lines <n|S-E>] [--tail <n>] [--keywords <k1,k2>] [--interval <n>]
- session <map|id> [--keywords <k1,k2>] [--limit <n>] [--summary|--messages]
- memory <store|search|list|read|update|delete> ["<title>" <content> | <query> | <id> ...] [--tags t1,t2] [--limit n]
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
            if (parsed.type === 'file') {
                return formatFileDisplayName(args.command);
            }
            if (parsed.type === 'session') {
                return formatSessionDisplayName(args.command);
            }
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
        const dynamicToolMeta = plugin?.dynamicToolMeta || {};

        switch (parsed.type) {
            case 'tool': {
                const { result, newDynamicTools, newDynamicToolMeta } = await handleToolCommand(parsed.action, parsed.args, context, dynamicTools, dynamicToolMeta, plugin);
                if (newDynamicTools && plugin) {
                    plugin.dynamicTools = newDynamicTools;
                }
                if (newDynamicToolMeta && plugin) {
                    plugin.dynamicToolMeta = newDynamicToolMeta;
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
                } else if (parsed.action === 'delete' && plugin) {
                    const name = parsed.args[0];
                    plugin.dynamicSkills = plugin.dynamicSkills.filter((s: any) => s.name !== name);
                }
                return result;
            }
            case 'task':
                return await handleTaskCommand(parsed.action, parsed.args, context);
            case 'memory':
                return await handleMemoryCommand(parsed.action, parsed.args);
            case 'file': {
                if (['write', 'insert', 'replace', 'delete', 'mkdir'].includes(parsed.action)) {
                    return `Please use the dedicated file_${parsed.action} tool for this operation (available in your tool list).`;
                }
                return await handleFileCommand(parsed.action, parsed.args, context);
            }
            case 'session':
                return await handleSessionCommand(parsed.action, parsed.args, context);
            case 'help':
                return `Siege Help:
Use this tool to manage your environment.
Commands:
- tool: Manage business tools (search, install, uninstall)
- skill: Manage specialized skills (search, install, uninstall, delete)
- task: Track multi-step operations (create, update, list)
  Status: pending, running, completed, failed
- memory: Persistent note storage (store, search, list, read, update, delete)
  Each note has a readable title, date, optional tags and an auto-generated id.
  memory store "<title>" <content> [--tags t1,t2]
  memory search <query> [--tags t1,t2] [--limit n]
  memory list [page] [limit]
  memory read <id> | memory update <id> "<new_title>" <new_content> | memory delete <id>
- file: Project file read and search operations (read/map/grep only)
  file read <path> [--lines <N|S-E>] [--tail <N>]
  file map [path] [--keywords <k1,k2>] [--interval <n>]
  file grep <pattern> [path] [--lines <N>]
  For write/insert/replace/delete/mkdir, use the dedicated file_* tools.
- session: Chat history search & retrieval (map, <id>)
  session map [--keywords <k1,k2>] [--limit <n>]
  session <id> [--summary|--messages]`;
            default:
                return `Unknown command type: ${parsed.type}. Try "help".`;
        }
    }
};

export default siegeTool;
