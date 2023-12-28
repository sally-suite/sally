import Start from './start-sheet';
import Create from './create';
import SheetChat from './sheet-chat';
// import Format from './format';
import Chart from './chart';
import Translate from './translate';
import Function from './function';
// import Edit from './edit';
import Edit from './edit-by-chat';
// import Leader from './leader'
import Analyst from './analyst'
import Calculator from './calculator'
import Main from './main'
import Filter from './filter'
import Format from './format'
import Flow from './flow'
import Vision from './vision'

export const plugins = [
  Main,
  Start,
  Create,
  Edit,
  Function,
  Calculator,
  Chart,
  Translate,
  Filter,
  Format,
  SheetChat,
  // Leader,
  Flow,
  Analyst,
  Vision
];

export const homeQuickReplies = (): any[] => {
  return [];
};
