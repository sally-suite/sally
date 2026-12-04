
import Translate from './translate-v2';
import Function from './function';
import Intelligent from './intelligent';
import Sally from './sally-sheet';
import Vision from './vision';
import Python from './python';

import Form from './form';

export const plugins = [
  Sally,
  Function,
  Python,
  Vision,
  Translate,
  Intelligent,
  Form,
];

export const homeQuickReplies = (): any[] => {
  return [];
};
