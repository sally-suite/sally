import { ITool } from 'chat-list/types/plugin';
import readDocument from './read-document';
import InsertText from './insert-text';
import getOoxmlMap from './get-ooxml-map';
import getDocumentMap from './get-document-map';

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
import insertChart from './insert-chart'
// import extractImages from './extract-images'

/**
 * Writing-related tools for the doc (Word) scenario.
 */
export const tools: ITool[] = [
  readDocument, InsertText, getOoxmlMap, getDocumentMap, appendTextChunk, commitTextInsert, replaceText, executeCommands,
  // Individual document modification tools
  applyStyle, insertElement, deleteElement, replaceCell, addComment, getStyle, ensureBookmark, addCrossRef, insertPageBreak, setPageLayout,
  editOoxml, queryOoxml, insertToc, insertChart
];

export default tools;
