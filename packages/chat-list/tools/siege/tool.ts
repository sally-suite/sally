
import { ChatState } from 'chat-list/types/plugin';
import { adaptMCPTools } from 'chat-list/mcp';

type DynamicToolMeta = {
    installedAt: number;
    lastUsedAt: number;
};

/**
 * Build the tool pool available to siege (search / install).
 *
 * MUST stay consistent with ChatPluginBase.buildTools: only tools enabled in
 * agentTools (i.e. the backend-configured plugin.tools list, or the built-in
 * default when no override) plus MCP tools are installable. Tools outside
 * this pool are reported as "not available for this agent" so the model can
 * never install a tool it would not be able to call afterwards.
 */
const buildAvailableTools = async (context: ChatState, plugin?: any) => {
    // Enabled tool ids for this agent (same source buildTools uses).
    let enabledIds: string[] | null = null;
    if (plugin && typeof plugin.getTools === 'function') {
        try {
            enabledIds = plugin.getTools()
                .filter((t: any) => t?.enable && t?.id)
                .map((t: any) => t.id);
        } catch {
            enabledIds = null;
        }
    }

    const registryTools = context.tools || [];
    const localTools = enabledIds
        ? registryTools.filter((tool) => enabledIds.includes(tool.name))
        : registryTools;

    // Tools that exist in the doc-type registry but are NOT configured for
    // this agent — used to give an accurate "not available" message.
    const unconfiguredTools = enabledIds
        ? registryTools.filter((tool) => !enabledIds.includes(tool.name))
        : [];

    const registry = context.mcpRegistry;
    if (!registry?.client?.isConnected) {
        return { tools: localTools, unconfiguredTools };
    }

    try {
        const discovered = await registry.discoverTools();
        const mcpTools = adaptMCPTools(discovered, registry);
        const merged = [...localTools, ...mcpTools];
        const unique = new Map<string, any>();
        merged.forEach((tool) => {
            if (tool?.name) unique.set(tool.name, tool);
        });
        return { tools: Array.from(unique.values()), unconfiguredTools };
    } catch {
        return { tools: localTools, unconfiguredTools };
    }
};

export const handleToolCommand = async (
    action: string,
    args: string[],
    context: ChatState,
    dynamicTools: string[],
    dynamicToolMeta: Record<string, DynamicToolMeta> = {},
    plugin?: any
): Promise<{ result: string, newDynamicTools?: string[], newDynamicToolMeta?: Record<string, DynamicToolMeta> }> => {
    const { tools, unconfiguredTools } = await buildAvailableTools(context, plugin);
    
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
        if (!tool) {
            const unconfigured = unconfiguredTools.find(t => t.name === name);
            if (unconfigured) {
                return { result: `Tool "${name}" is not available for this agent (not in the configured tool list). You can only use the tools listed in your system prompt.` };
            }
            return { result: `Tool "${name}" not found.` };
        }
        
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
