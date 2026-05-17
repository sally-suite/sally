
import { saveMemory, getMemories } from 'chat-list/service/user-memory';

export const handleMemoryCommand = async (action: string, args: string[]): Promise<string> => {
    if (action === 'store') {
        const content = args.join(' ');
        if (!content) return 'Memory content is empty.';
        
        await saveMemory({
            name: `mem_${Date.now()}`,
            content,
            tags: [],
            category: 'siege'
        });
        return 'Information stored in persistent memory.';
    }

    if (action === 'retrieve') {
        const query = args.join(' ').toLowerCase();
        const limit = 3;
        const allMemories = await getMemories();
        
        const results = allMemories
            .filter(m => m.content.toLowerCase().includes(query))
            .slice(0, limit);
            
        if (results.length === 0) return 'No relevant memories found.';
        
        return 'Retrieved memories:\n' + results.map((m, i) => `${i+1}. ${m.content}`).join('\n');
    }

    return `Unknown memory action: ${action}. Available: store, retrieve.`;
};
