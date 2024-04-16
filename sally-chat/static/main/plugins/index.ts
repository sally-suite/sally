
import Python from 'chat-list/plugins/python'
import Vision from 'chat-list/plugins/vision'
import Analyst from 'chat-list/plugins/analyst-v2'
import Sally from './sally'
export const plugins = [
    Sally,
    Analyst,
    Vision,
    Python
];

export const homeQuickReplies = (): any[] => {
    return [];
};
