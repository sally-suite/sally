import Translate from './translate-v2';
import Function from './function';
import Sally from './sally-sheet';
import Vision from './vision';
import Coder from './coder';
import Python from './python';
import Eric from './eric';

export const plugins = [
  Sally,
  Function,
  Coder,
  Python,
  Vision,
  Translate,
  Eric
];

export const homeQuickReplies = (): any[] => {
  return [];
};
