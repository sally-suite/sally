import { ITool } from 'chat-list/types/plugin';
// import getSelectedText from './get-selected-text';
import getDocument from './get-document-content';
// import generateArticle from './generate_article';
import InsertText from './insert-text';
import searchPapers from './search_papers';
import getDocumentMap from './get-document-map';
import readOoxml from './read-ooxml';
import ooxmlReplace from './ooxml-replace';
import appendOoxmlChunk from './append-ooxml-chunk';
import commitOoxmlReplace from './commit-ooxml-replace';

export const tools: ITool[] = [
  getDocument, InsertText, searchPapers, getDocumentMap, readOoxml, ooxmlReplace, appendOoxmlChunk, commitOoxmlReplace
];

export default tools;