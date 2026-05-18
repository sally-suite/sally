import { ITool } from 'chat-list/types/plugin';
// import getValues from './get-values';
// import setValues from './set-values';
import getValuesByRange from './get-values-by-range';
import setValuesByRange from './set-values-by-range';
// import createByCondition from './create-by-condition'
// import search from 'chat-list/tools/common/search';

export const tools: ITool[] = [
    getValuesByRange,
    setValuesByRange,
    // getValues,
    // setValues,
    // createByCondition
    // search
];
export default tools;