import Start from './start-sheet';
import Create from './create';
import SheetChat from './sheet-chat';
// import Format from './format';
import Chart from './chart-v2';
import Translate from './translate-v2';
import Function from './function';
// import Edit from './edit';
// import Edit from './edit-by-chat';
// import Leader from './leader'
import Intelligent from './intelligent'
// import Analyst from './analyst'
import Analyst from './analyst-v2'

import Calculator from './calculator'
// import Main from './main'
import Sally from './sally'
import Filter from './filter'
import Format from './format'
import Flow from './flow'
import Vision from './vision'
import Coder from './coder'
import ChatSheet from './chat-sheet'

export const plugins = [
  // Main,
  Sally,
  // Start,
  // Create,
  // Edit,
  Function,
  // Calculator,
  Chart,
  Translate,
  // Filter,
  // Format,
  // SheetChat,
  // Leader,
  // Flow,
  Intelligent,
  Analyst,
  Vision,
  Coder,
  ChatSheet
  // Analyst
];

export const homeQuickReplies = (): any[] => {
  return [];
};
