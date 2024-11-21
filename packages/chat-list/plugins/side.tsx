
// import Python from 'chat-list/plugins/python'
import Vision from 'chat-list/plugins/vision'
// import Analyst from 'chat-list/plugins/analyst-v2'
// import Uml from './uml';
// import Formula from './formula'
import Sally from './sally-side'
import Stock from './stock'
import Crypto from './crypto'
import PowerPoint from 'chat-list/plugins/presentation';
import Article from 'chat-list/plugins/article';
import Eric from './eric';
// import Paper from './paper';
import Formula from './formula'
import Latext from './latex'
export const plugins = [
    Sally,
    // Formula,
    // Paper,
    Article,
    PowerPoint,
    Latext,
    // Uml
    Formula,
    Vision,
    // Stock,
    // Crypto,
    Eric
    // Python
];

export const homeQuickReplies = (): any[] => {
    return [];
};
