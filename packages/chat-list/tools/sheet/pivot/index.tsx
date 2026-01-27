
import { ITool } from 'chat-list/types/plugin';
import createPivotTable from './create-pivot-table';
import createPivotChart from './create-pivot-chart';
import getPivotTables from './get-pivot-tables';
export const tools: ITool[] = [
  createPivotTable,
  createPivotChart,
  getPivotTables
];

export default tools;