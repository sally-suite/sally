import Start from './start-sheet';
import Create from './create';
import SheetChat from './sheet-chat';
// import Format from './format';
import Chart from './chart';
import Translate from './translate';
import Function from './function';
// import Edit from './edit';
// import Edit from './edit-by-chat';
// import Leader from './leader'
import Intelligent from './intelligent'
// import Analyst from './analyst'
import Analyst from './analyst-v2'

import Calculator from './calculator'
import Main from './main'
import Sally from './sally'
import Filter from './filter'
// import Format from './format'
import Flow from './flow'
import Vision from './vision'
import Coder from './coder'
export const plugins = [
  // Main,
  Sally,
  // Start,
  // Create,
  // Edit,
  // Intelligent,
  // Function,
  // Calculator,
  // Chart,
  // Translate,
  // Filter,
  // Format,
  // SheetChat,
  // Leader,
  // Flow,
  // Analyst,
  Vision,
  Coder,
  Analyst
];

export const homeQuickReplies = (): any[] => {
  return [];
};
