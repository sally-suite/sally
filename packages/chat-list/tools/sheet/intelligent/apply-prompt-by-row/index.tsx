import { IMessageBody } from 'chat-list/types/chat';
import instruction from './instruction.md'
import { ChatState, ITool } from 'chat-list/types/plugin';
import { buildChatMessage } from 'chat-list/utils';
import sheetApi from '@api/sheet';
import { template } from 'chat-list/utils';
import systemData from './row-prompt.md'
import { getValues, getValuesByRange } from 'chat-list/service/sheet'

export const buildDataModeSystemMessage = async (): Promise<string> => {
  const data = await getValues();
  const prompt = template(systemData, {
    tableData: JSON.stringify(data)
  })

  return prompt;
}

export const func = async ({ requirements, column, context, dataContext }: { requirements: string, column: string, context: ChatState, dataContext: string }) => {
  console.log('apply_prompt_by_row', requirements, column);
  const firtRow = await getValuesByRange('1:1');
  const values = await getValues();
  const { row, col, rowNum, colNum, } = await sheetApi.getRowColNum();
  const titles = firtRow[0];
  console.log('titles', titles);

  const includeTitle = titles[0] == values[0][0];
  let rows = values;
  let startRow = row;
  if (includeTitle) {
    rows = values.slice(1);
    startRow = row + 1;
  }
  const prompts: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowPrompt = titles.map((title, n) => {
      if (title == '') {
        return '';
      }
      return `[${title}]\n${row[n]}\n`
    }).join('\n')
    const prompt = `## User Requirement\n\n${requirements}## Context Information:\n${rowPrompt}`;
    prompts.push(prompt)
  }

  console.log('prompts', prompts)

  let columnNum = col + colNum;
  if (column) {
    const columnIndex = titles.indexOf(column);
    if (columnIndex >= 0) {
      columnNum = columnIndex + 1;
    }
  }

  console.log('columnNum', columnNum)

  try {
    for (let m = 0; m < prompts.length; m++) {
      const prompt = prompts[m];
      const messages: IMessageBody[] = [{
        role: 'system',
        content: prompt,
      }, {
        role: 'user',
        content: requirements
      }]
      const { content } = await context.chat({ messages });
      console.log('setValuesByRange', [[content]], startRow + m, columnNum, 1, 1)
      await sheetApi.setValuesByRange([[content]], startRow + m, columnNum, 1, 1);
    }
    return buildChatMessage(`All tasks have been completed and the sheet has been updated.`, 'text', 'assistant',);
  } catch (err) {
    return buildChatMessage(`Exception:${err.message}`, 'text', 'assistant',);
  }
}

export default {
  type: 'function',
  name: 'apply_prompt_by_row',
  description: instruction,
  parameters: {
    "type": "object",
    "properties": {
      "requirements": {
        "type": "string",
        "description": `user requirements`
      },
      "column": {
        "type": "string",
        "description": `fill result to this column`
      },
    },
    "required": ['requirements']
  },
  func
} as unknown as ITool;
