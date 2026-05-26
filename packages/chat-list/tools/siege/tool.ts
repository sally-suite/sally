
import { ChatState } from 'chat-list/types/plugin';
import { adaptMCPTools } from 'chat-list/mcp';

const buildAvailableTools = async (context: ChatState) => {
    const localTools = context.tools || [];
    const registry = context.mcpRegistry;

    if (!registry?.client?.isConnected) {
        return localTools;
    }

    try {
        const discovered = await registry.discoverTools();
        const mcpTools = adaptMCPTools(discovered, registry);
        const merged = [...localTools, ...mcpTools];
        const unique = new Map<string, any>();
        merged.forEach((tool) => {
            if (tool?.name) unique.set(tool.name, tool);
        });
        return Array.from(unique.values());
    } catch {
        return localTools;
    }
};

export const handleToolCommand = async (action: string, args: string[], context: ChatState, dynamicTools: string[]): Promise<{ result: string, newDynamicTools?: string[] }> => {
    const tools = await buildAvailableTools(context);
    
    if (action === 'search') {
        const query = args.join(' ').toLowerCase();
        const results = tools.filter(t => 
            t.name.toLowerCase().includes(query) || 
            t.description.toLowerCase().includes(query)
        );
        if (results.length === 0) return { result: 'No tools found matching your query.' };
        return { 
            result: 'Available tools:\n' + results.map(t => `- ${t.name}: ${t.description}`).join('\n') 
        };
    }

    if (action === 'install') {
        const name = args[0];
        const tool = tools.find(t => t.name === name);
        if (!tool) return { result: `Tool "${name}" not found.` };
        
        if (dynamicTools.includes(name)) return { result: `Tool "${name}" is already installed.` };
        
        if (dynamicTools.length >= 5) {
            return { result: 'You can only install up to 5 dynamic tools. Please uninstall one first.' };
        }

        const newTools = [...dynamicTools, name];
        return { 
            result: `Tool "${name}" installed successfully. You can now call it directly.`,
            newDynamicTools: newTools
        };
    }

    if (action === 'uninstall') {
        const name = args[0];
        if (!dynamicTools.includes(name)) return { result: `Tool "${name}" is not installed.` };
        
        const newTools = dynamicTools.filter(t => t !== name);
        return { 
            result: `Tool "${name}" uninstalled successfully.`,
            newDynamicTools: newTools
        };
    }

    return { result: `Unknown tool action: ${action}. Available: search, install, uninstall.` };
};
