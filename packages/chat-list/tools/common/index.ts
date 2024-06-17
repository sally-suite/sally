import { ITool } from 'chat-list/types/plugin';
import createImage from './create-image';
import searchImage from './search-image';
import search from './search'
import chatWithSite from './chat-with-site'

export const tools: ITool[] = [
    createImage,
    searchImage,
    search,
    chatWithSite
];

export default tools;