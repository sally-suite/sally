import { ITool } from 'chat-list/types/plugin';
// import getSelectedText from './get-selected-text';
import readDocument from './read-document';
// import generateArticle from './generate_article';
import InsertText from './insert-text';
import searchPapers from './search_papers';
import getOoxmlMap from './get-ooxml-map';
import getDocumentMap from './get-document-map';
// import readOoxml from './read-ooxml';
// import ooxmlReplace from './ooxml-replace';
// import appendOoxmlChunk from './append-ooxml-chunk';
// import commitOoxmlReplace from './commit-ooxml-replace';
// import commitOoxmlInsert from './commit-ooxml-insert';

import appendTextChunk from './append-text-chunk';
import commitTextInsert from './commit-text-insert';
import replaceText from './replace-text';
import executeCommands from './execute-commands';

export const tools: ITool[] = [
  readDocument, InsertText, searchPapers, getOoxmlMap, getDocumentMap, appendTextChunk, commitTextInsert, replaceText, executeCommands
];

export default tools;