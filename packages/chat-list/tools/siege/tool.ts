
import { ChatState } from 'chat-list/types/plugin';
import { adaptMCPTools } from 'chat-list/mcp';

type DynamicToolMeta = {
    installedAt: number;
    lastUsedAt: number;
};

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

export const handleToolCommand = async (
    action: string,
    args: string[],
    context: ChatState,
    dynamicTools: string[],
    dynamicToolMeta: Record<string, DynamicToolMeta> = {}
): Promise<{ result: string, newDynamicTools?: string[], newDynamicToolMeta?: Record<string, DynamicToolMeta> }> => {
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

        const now = Date.now();
        let nextTools = [...dynamicTools];
        let nextMeta = { ...dynamicToolMeta };
        let evictedTool = '';

        if (nextTools.length >= 5) {
            const removable = nextTools
                .map((toolName) => ({
                    name: toolName,
                    score: nextMeta[toolName]?.lastUsedAt ?? nextMeta[toolName]?.installedAt ?? 0,
                }))
                .sort((a, b) => a.score - b.score);
            evictedTool = removable[0]?.name || '';
            if (evictedTool) {
                nextTools = nextTools.filter((toolName) => toolName !== evictedTool);
                delete nextMeta[evictedTool];
            }
        }

        nextTools = [...nextTools, name];
        nextMeta[name] = {
            installedAt: now,
            lastUsedAt: now,
        };
        return { 
            result: evictedTool
                ? `Tool "${name}" installed successfully. Auto-uninstalled least recently used tool "${evictedTool}". You can now call it directly.`
                : `Tool "${name}" installed successfully. You can now call it directly.`,
            newDynamicTools: nextTools,
            newDynamicToolMeta: nextMeta
        };
    }

    if (action === 'uninstall') {
        const name = args[0];
        if (!dynamicTools.includes(name)) return { result: `Tool "${name}" is not installed.` };
        
        const newTools = dynamicTools.filter(t => t !== name);
        const nextMeta = { ...dynamicToolMeta };
        delete nextMeta[name];
        return { 
            result: `Tool "${name}" uninstalled successfully.`,
            newDynamicTools: newTools,
            newDynamicToolMeta: nextMeta
        };
    }

    return { result: `Unknown tool action: ${action}. Available: search, install, uninstall.` };
};
