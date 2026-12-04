import { ChatState, SiegeTask } from 'chat-list/types/plugin';

export const handleTaskCommand = async (action: string, args: string[], context: ChatState): Promise<string> => {
    const { tasks, setTasks, plugin } = context;
    const conversationId = plugin?.conversationId;

    if (action === 'create') {
        const description = args.join(' ');
        const newTask: SiegeTask = {
            id: `task_${Date.now()}`,
            conversationId,
            description,
            status: 'pending',
            createdAt: Date.now()
        };
        setTasks(prev => [...prev, newTask]);
        return `Task created successfully. ID: ${newTask.id}`;
    }

    if (action === 'update') {
        const [id, status, ...summaryParts] = args;
        const summary = summaryParts.join(' ');
        const taskIndex = tasks.findIndex(t => t.id === id);
        if (taskIndex === -1) return `Task with ID "${id}" not found.`;

        const validStatuses = ['pending', 'running', 'completed', 'failed'];
        if (!validStatuses.includes(status)) {
            return `Invalid status "${status}". Valid options: ${validStatuses.join(', ')}`;
        }

        setTasks(prev => prev.map(t => 
            t.id === id 
                ? { ...t, status: status as SiegeTask['status'], summary: summary || t.summary } 
                : t
        ));
        return `Task "${id}" updated to ${status}.`;
    }

    if (action === 'list') {
        const filterStatus = args[0];
        // Filter by current conversation
        let sessionTasks = tasks.filter(t => t.conversationId === conversationId);
        
        if (filterStatus && filterStatus !== 'all') {
            sessionTasks = sessionTasks.filter(t => t.status === filterStatus);
        }
        
        if (sessionTasks.length === 0) return 'No tasks found for this conversation.';
        
        return 'Current Tasks:\n' + sessionTasks.map(t => 
            `- [${t.id}] ${t.description} (${t.status})${t.summary ? `: ${t.summary}` : ''}`
        ).join('\n');
    }

    return `Unknown task action: ${action}. Available: create, update, list.`;
};
