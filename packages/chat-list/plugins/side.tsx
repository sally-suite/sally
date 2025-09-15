
import Vision from 'chat-list/plugins/vision';
import Sally from './sally-side';
// import PowerPoint from 'chat-list/plugins/presentation';
// import Article from 'chat-list/plugins/article';
import Image from './image';

import Eric from './eric';
// import Formula from './formula';
import Latex from './latex';
// import Uml from './uml'
export const plugins = [
    Sally,
    // Article,
    // PowerPoint,
    Latex,
    // Uml,
    // Formula,
    Vision,
    Image,
    Eric
];

export const homeQuickReplies = (): any[] => {
    return [];
};
