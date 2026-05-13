import { ITool } from 'chat-list/types/plugin';
import createImage from './create-image';
// import searchImage from './search-image';
import search from './search';
import readPageContent from './get-page-content'
// import drawio from './drawio'
import saveAsSkill from './save-as-skill'
import saveMemory from './save-memory'
import createSlide from './create-slide'
// import createInfographic from './create-infographic'
// import searchPaper from './search_papers';
// import searchNews from './search-news';
// import chatWithSite from './chat-with-site'

export const tools: ITool[] = [
    createImage,
    // searchImage,
    search,
    readPageContent,
    // drawio,
    saveAsSkill,
    saveMemory,
    createSlide
    // createInfographic
    // searchPaper,
    // searchNews,
    // chatWithSite
];

export default tools;
