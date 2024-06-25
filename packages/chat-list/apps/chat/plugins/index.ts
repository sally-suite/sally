
import Python from 'chat-list/plugins/python'
import Vision from 'chat-list/plugins/vision'
import Analyst from 'chat-list/plugins/analyst-v2'
// import Planner from 'chat-list/plugins/planner'
// import Formula from 'chat-list/plugins/formula';
import Stock from 'chat-list/plugins/stock';

import Sally from './sally';

export const plugins = [
    // Planner,
    Sally,
    Python,
    Analyst,
    Vision,
    Stock,
];

export const homeQuickReplies = (): any[] => {
    return [];
};
