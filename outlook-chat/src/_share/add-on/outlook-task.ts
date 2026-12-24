import { TodoTask, TodoTaskResult } from 'chat-list/types/api/email'
import { getGraphAccessToken } from "./outlook-auth";


/**
 * 获取默认的任务列表 ID
 */
async function getDefaultTaskListId(accessToken: string): Promise<string> {
    const graphEndpoint = 'https://graph.microsoft.com/v1.0/me/todo/lists';

    const response = await fetch(graphEndpoint, {
        method: 'GET',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
        }
    });

    if (!response.ok) {
        throw new Error(`获取任务列表失败: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    // 寻找默认列表，通常显示名称为 "Tasks" 或 "任务"
    // 如果找不到，就使用第一个列表
    const defaultList = data.value.find((list: any) => list.wellKnownListName === 'defaultList') || data.value[0];

    if (!defaultList) {
        throw new Error('未找到任务列表');
    }

    return defaultList.id;
}

/**
 * 创建待办任务
 */
export const createTodoTask = async (task: TodoTask): Promise<TodoTaskResult> => {
    try {
        const accessToken = await getGraphAccessToken();
        const listId = await getDefaultTaskListId(accessToken);

        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/todo/lists/${listId}/tasks`;

        // 构建请求体
        const taskBody: any = {
            title: task.title,
            importance: task.importance || 'normal',
            status: task.status || 'notStarted'
        };

        if (task.body) {
            taskBody.body = {
                content: task.body,
                contentType: 'text'
            };
        }

        if (task.dueDateTime) {
            taskBody.dueDateTime = {
                dateTime: task.dueDateTime,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
            };
        }

        if (task.reminderDateTime) {
            taskBody.reminderDateTime = {
                dateTime: task.reminderDateTime,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
            };
        }

        const response = await fetch(graphEndpoint, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(taskBody)
        });

        if (!response.ok) {
            throw new Error(`创建任务失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();

        return {
            id: data.id,
            title: data.title,
            body: data.body?.content || '',
            dueDateTime: data.dueDateTime?.dateTime || undefined,
            importance: data.importance,
            reminderDateTime: data.reminderDateTime?.dateTime || undefined,
            status: data.status,
            createdDateTime: data.createdDateTime
        };
    } catch (error) {
        console.error('创建待办任务失败:', error);
        throw new Error(`创建待办任务失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

/**
 * 获取待办任务列表
 */
export const getTodoTasks = async (maxResults: number = 20): Promise<TodoTaskResult[]> => {
    try {
        const accessToken = await getGraphAccessToken();
        const listId = await getDefaultTaskListId(accessToken);

        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/todo/lists/${listId}/tasks`;

        // 构建查询参数
        const params = new URLSearchParams({
            $top: maxResults.toString(),
            $orderby: 'createdDateTime desc',
            $filter: "status ne 'completed'" // 默认获取未完成的任务
        });

        const response = await fetch(`${graphEndpoint}?${params.toString()}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error(`获取任务列表失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();

        return data.value.map((item: any) => ({
            id: item.id,
            title: item.title,
            body: item.body?.content || '',
            dueDateTime: item.dueDateTime?.dateTime || undefined,
            importance: item.importance,
            reminderDateTime: item.reminderDateTime?.dateTime || undefined,
            status: item.status,
            createdDateTime: item.createdDateTime
        }));
    } catch (error) {
        console.error('获取待办任务失败:', error);
        throw new Error(`获取待办任务失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

/**
 * 更新待办任务
 */
export const updateTodoTask = async (taskId: string, updates: Partial<TodoTask>): Promise<TodoTaskResult> => {
    try {
        const accessToken = await getGraphAccessToken();
        const listId = await getDefaultTaskListId(accessToken);

        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/todo/lists/${listId}/tasks/${taskId}`;

        const taskBody: any = {};

        if (updates.title) taskBody.title = updates.title;
        if (updates.importance) taskBody.importance = updates.importance;
        if (updates.status) taskBody.status = updates.status;

        if (updates.body !== undefined) {
            taskBody.body = {
                content: updates.body,
                contentType: 'text'
            };
        }

        if (updates.dueDateTime) {
            taskBody.dueDateTime = {
                dateTime: updates.dueDateTime,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
            };
        }

        if (updates.reminderDateTime) {
            taskBody.reminderDateTime = {
                dateTime: updates.reminderDateTime,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
            };
        }

        const response = await fetch(graphEndpoint, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(taskBody)
        });

        if (!response.ok) {
            throw new Error(`更新任务失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();

        return {
            id: data.id,
            title: data.title,
            body: data.body?.content || '',
            dueDateTime: data.dueDateTime?.dateTime || undefined,
            importance: data.importance,
            reminderDateTime: data.reminderDateTime?.dateTime || undefined,
            status: data.status,
            createdDateTime: data.createdDateTime
        };
    } catch (error) {
        console.error('更新待办任务失败:', error);
        throw new Error(`更新待办任务失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

/**
 * 删除待办任务
 */
export const deleteTodoTask = async (taskId: string): Promise<void> => {
    try {
        const accessToken = await getGraphAccessToken();
        const listId = await getDefaultTaskListId(accessToken);

        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/todo/lists/${listId}/tasks/${taskId}`;

        const response = await fetch(graphEndpoint, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${accessToken}`
            }
        });

        if (!response.ok) {
            throw new Error(`删除任务失败: ${response.status} ${response.statusText}`);
        }
    } catch (error) {
        console.error('删除待办任务失败:', error);
        throw new Error(`删除待办任务失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};