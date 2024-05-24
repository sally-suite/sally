import { ITool } from 'chat-list/types/plugin';
import getValues from './get-values'
import setValues from './set-values'
// import createByCondition from './create-by-condition'
export const tools: ITool[] = [
    getValues,
    setValues,
    // createByCondition
];
export default tools;