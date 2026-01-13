import { ITool } from 'chat-list/types/plugin';
import getRecentEmailHistory from './get-recent-email-history';

export const tools: ITool[] = [
    getRecentEmailHistory
];

export default tools;
