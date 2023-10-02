import { template } from 'chat-list/utils';
import genExp from './prompts/gen-exp-v1.md'
import sheetApi from '@api/sheet'


export const buildFunctionCreateMessages = async (input: string) => {
  const columns = await sheetApi.getHeaderList();
  const rowColNum = await sheetApi.getRowColNum();
  const prompt = template(genExp, {
    input,
    rowNum: rowColNum.rowNum,
    colNum: rowColNum.colNum,
    columns: columns.join(',')
  })
  const context = {
    role: 'user',
    content: prompt
  }

  return [
    context
  ]
}
