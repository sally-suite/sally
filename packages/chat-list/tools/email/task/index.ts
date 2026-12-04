import { ITool } from 'chat-list/types/plugin';
import createTodo from './create-todo';
import getTodos from './get-todos';
import updateTodo from './update-todo';
import deleteTodo from './delete-todo';

export const tools: ITool[] = [
    createTodo,
    getTodos,
    updateTodo,
    deleteTodo
];

export default tools;
