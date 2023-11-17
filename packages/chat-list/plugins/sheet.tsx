import Start from './start-sheet';
import Create from './create';
import SheetChat from './sheet-chat';
// import Format from './format';
import Chart from './chart';
import Translate from './translate';
import Function from './function';
// import Edit from './edit';
import Edit from './edit-by-chat';
import Leader from './leader'
import Analyst from './analyst'
import Calculator from './calculator'
import Main from './main'
import Filter from './filter'
export const plugins = [
  Main,
  Start,
  // Leader,
  // Analyst,
  // Calculator,
  Create,
  Edit,
  Function,
  // Format,
  Chart,
  Translate,
  // Filter,
  SheetChat,
];

export const homeQuickReplies = (): any[] => {
  return [];
};
