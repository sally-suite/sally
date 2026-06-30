
import { saveUserMemory, getAllUserMemories, deleteUserMemory } from 'chat-list/service/memory';

export const handleMemoryCommand = async (action: string, args: string[]): Promise<string> => {
    if (action === 'store') {
        const content = args.join(' ');
        if (!content) return 'Memory content is empty.';
        
        await saveUserMemory({
            name: `mem_${Date.now()}`,
            content,
            createdAt: new Date().toISOString()
        });
        return 'Information stored in persistent memory.';
    }

    if (action === 'retrieve') {
        const query = args.join(' ').toLowerCase();
        const limit = 5;
        const allMemories = await getAllUserMemories();
        
        // Filter out 'user_personal_profile' and filter by query
        const results = allMemories
            .filter(m => m.name !== 'user_personal_profile')
            .filter(m => m.content.toLowerCase().includes(query))
            .sort((a, b) => b.name.localeCompare(a.name)); // newest first
            
        if (results.length === 0) return 'No relevant memories found.';
        
        const listText = results
            .slice(0, limit)
            .map((m, i) => `[${i + 1}] ID: ${m.name} | ${m.content}`)
            .join('\n');
            
        return `Retrieved memories (Showing top ${Math.min(limit, results.length)} of ${results.length}):\n${listText}`;
    }

    if (action === 'list') {
        const page = parseInt(args[0], 10) || 1;
        const limit = parseInt(args[1], 10) || 5;
        
        if (page < 1 || limit < 1) {
            return 'Invalid page or limit. They must be positive integers.';
        }
        
        const allMemories = await getAllUserMemories();
        const dynamicMemories = allMemories
            .filter(m => m.name !== 'user_personal_profile')
            .sort((a, b) => b.name.localeCompare(a.name)); // newest first
            
        if (dynamicMemories.length === 0) {
            return 'No memories stored yet.';
        }
        
        const total = dynamicMemories.length;
        const totalPages = Math.ceil(total / limit);
        
        if (page > totalPages) {
            return `Page ${page} does not exist. Total pages: ${totalPages}.`;
        }
        
        const start = (page - 1) * limit;
        const paginated = dynamicMemories.slice(start, start + limit);
        
        const listText = paginated
            .map((m, i) => `[${start + i + 1}] ID: ${m.name} | ${m.content}`)
            .join('\n');
            
        return `Memory List (Page ${page}/${totalPages}, Total: ${total}):\n${listText}\n\nTo delete a memory, use command: \`siege "memory delete <index>"\` or \`siege "memory delete <ID>"\`.`;
    }

    if (action === 'delete') {
        const idOrIndex = args[0];
        if (!idOrIndex) return 'Please specify a memory ID or index to delete.';
        
        const allMemories = await getAllUserMemories();
        const dynamicMemories = allMemories
            .filter(m => m.name !== 'user_personal_profile')
            .sort((a, b) => b.name.localeCompare(a.name)); // newest first
            
        const index = parseInt(idOrIndex, 10);
        let targetName = '';
        
        if (!isNaN(index)) {
            if (index < 1 || index > dynamicMemories.length) {
                return `Invalid index: ${index}. Total active memories: ${dynamicMemories.length}.`;
            }
            targetName = dynamicMemories[index - 1].name;
        } else {
            const found = dynamicMemories.find(m => m.name === idOrIndex);
            if (!found) {
                return `Memory ID '${idOrIndex}' not found.`;
            }
            targetName = found.name;
        }
        
        await deleteUserMemory(targetName);
        return `Memory '${targetName}' successfully deleted.`;
    }

    return `Unknown memory action: ${action}. Available: store, retrieve, list, delete.`;
};
