import { ITool } from 'chat-list/types/plugin';
import createImage from './create-image';
// import searchImage from './search-image';
import search from './search';
import readPageContent from './get-page-content'
// import drawio from './drawio'
import saveAsSkill from './save-as-skill'
import updateUserProfile from './update-user-profile'
import createSlide from './create-slide'
import execute from './cli'
import wiki from './wiki'
import analyzeImage from './analyze-image'
import pdfToImage from './pdf-to-image'
import getDocumentDiscussion from './get-document-discussion'
// import readFileContent from './read-file'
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
    updateUserProfile,
    createSlide,
    execute,
    wiki,
    analyzeImage,
    pdfToImage,
    getDocumentDiscussion,
    // readFileContent
    // createInfographic
    // searchPaper,
    // searchNews,
    // chatWithSite
];

export default tools;
