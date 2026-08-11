import { ITool } from 'chat-list/types/plugin';
// import getSelectedText from './get-selected-text';
import readDocument from './read-document';
// import generateArticle from './generate_article';
import InsertText from './insert-text';
// import searchPapers from './search_papers';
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

// New individual tools extracted from execute-commands
import applyStyle from './apply-style';
import insertElement from './insert-element';
import deleteElement from './delete-element';
import replaceCell from './replace-cell';
import addComment from './add-comment';
import getStyle from './get-style';
import ensureBookmark from './ensure-bookmark';
import addCrossRef from './add-cross-ref';
import insertPageBreak from './insert-page-break';
import setPageLayout from './set-page-layout';
import editOoxml from './edit-ooxml'
import queryOoxml from './query-ooxml'
import insertToc from './insert-toc'

export const tools: ITool[] = [
  readDocument, InsertText, getOoxmlMap, getDocumentMap, appendTextChunk, commitTextInsert, replaceText, executeCommands,
  // Individual document modification tools
  applyStyle, insertElement, deleteElement, replaceCell, addComment, getStyle, ensureBookmark, addCrossRef, insertPageBreak, setPageLayout,
  editOoxml, queryOoxml, insertToc
];

export default tools;
