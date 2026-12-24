import { ITool } from 'chat-list/types/plugin';
import editOoxml from './edit-ooxml';
import getOoxmlMap from './get-ooxml-map';
import getNodeOoxml from './get-node-ooxml';
import readOoxml from './read-ooxml';
import findReplace from './find-replace';
import insertOoxml from './insert-ooxml';

export default [
  getOoxmlMap,
  getNodeOoxml,
  readOoxml,
  findReplace,
  insertOoxml,
  editOoxml,
] as unknown as ITool[];
