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

// import Main from './main'
import Sally from './sally-sheet'
import Filter from './filter'
import Vision from './vision'
import Knowledge from './knowledge'
import Python from './python'
import Vba from './vba'
import Form from './form'
import Jupyter from './jupyter'
import Eric from './eric'

export const plugins = [
  Sally,
  // Function,
  // Filter,
  // Chart,
  Python,
  Jupyter,
  Vba,
  Vision,
  Translate,
  Intelligent,
  // Analyst,
  // Knowledge,
  // Form,
  Eric
];

export const homeQuickReplies = (): any[] => {
  return [];
};
