import genFormulaPrompt from './prompts/gen-formula.v1.md'
import { chatByPrompt } from 'chat-list/service/message';
import instruction from './prompts/instruction.md'
import { buildChatMessage, columnNum2letter, parseCellAddress } from 'chat-list/utils';
import CardFormulaInfo from 'chat-list/components/card-formula-info';
import React from 'react';
import { publish, subscribe, unsubscribe } from 'chat-list/msb/public'

export const func = async (input: string) => {

  // this.context.appendMsg(this.buildChatMessage(content));

  return new Promise((resolve, reject) => {
    const msg = buildChatMessage(
      <CardFormulaInfo onSubmit={async (formInfo) => {
        const start = formInfo.dataRangeCells.split(':')[0];
        const { column, row } = parseCellAddress(start);
        const headers = formInfo.headers.split(',').map((h, i) => {
          const letter = columnNum2letter(column + i + 1)
          return `${h}<${letter}${row}>`
        }).join(' , ')
        const dataContext = `
  Here is the information about data range:
  
  1. DATA RANGE CELLS: ${formInfo.dataRangeCells}
  2. HEADER NAMES: ${headers}
  3. HEADER IN DATA RANGE: ${formInfo.headerInDataRange}
  
  User requirements:${input}
  `;
        try {
          const result = await chatByPrompt(genFormulaPrompt, dataContext);
          resolve(result.content)
        } catch (e) {
          reject(e)
        }

      }} />, 'card', 'assistant')
    publish(msg);
  })

}

func.meta = {
  name: 'function',
  description: instruction,
  parameters: {
    "type": "object",
    "properties": {
      "content": {
        "type": "string",
        "description": `User input message`
      },
    },
    "required": ['content']
  }
}
export default func;