import { ITool } from 'chat-list/types/plugin';
import createImage from './create-image';
import searchImage from './search-image';
import search from './search'

export const tools: ITool[] = [
    createImage,
    searchImage,
    search
];

export default tools;