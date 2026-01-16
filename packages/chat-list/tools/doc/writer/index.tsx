import { ITool } from 'chat-list/types/plugin';
// import getSelectedText from './get-selected-text';
import getDocument from './get-document-content';
// import generateArticle from './generate_article';
import InsertText from './insert-text';
import searchPapers from './search_papers';
export const tools: ITool[] = [
  getDocument, InsertText, searchPapers
];

export default tools;