
import { ChatState } from 'chat-list/types/plugin';

export const handleToolCommand = async (action: string, args: string[], context: ChatState, dynamicTools: string[]): Promise<{ result: string, newDynamicTools?: string[] }> => {
    const { tools } = context;
    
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
