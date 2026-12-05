import { TodoTask, TodoTaskResult } from 'chat-list/types/api/email'
import { getOutlookHost } from './utils';


/**
 * 创建待办任务
 * @param task 待办任务对象
 */
export const createTodoTask = async (task: TodoTask): Promise<TodoTaskResult> => {
    const outlook = getOutlookHost();
    const result = await outlook.createTodoTask(JSON.stringify(task));
    if (typeof result === 'string') {
        return JSON.parse(result);
    }
    return result;
};

/**
 * 获取待办任务列表
 * @param maxResults 最大结果数
 */
export const getTodoTasks = async (maxResults: number = 20): Promise<TodoTaskResult[]> => {
    const outlook = getOutlookHost();
    const result = await outlook.getTodoTasks(maxResults);
    if (typeof result === 'string') {
        return JSON.parse(result);
    }
    return result;
};

/**
 * 更新待办任务
 * @param taskId 任务ID
 * @param updates 更新内容
 */
export const updateTodoTask = async (taskId: string, updates: Partial<TodoTask>): Promise<TodoTaskResult> => {
    const outlook = getOutlookHost();
    const result = await outlook.updateTodoTask(taskId, JSON.stringify(updates));
    if (typeof result === 'string') {
        return JSON.parse(result);
    }
    return result;
};

/**
 * 删除待办任务
 * @param taskId 任务ID
 */
export const deleteTodoTask = async (taskId: string): Promise<void> => {
    const outlook = getOutlookHost();
    await outlook.deleteTodoTask(taskId);
};