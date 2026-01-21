import { ITool } from 'chat-list/types/plugin';
import getRecentEmailHistory from './get-recent-email-history';
import searchEmail from './search-email';

export const tools: ITool[] = [
    getRecentEmailHistory,
    searchEmail
];

export default tools;
