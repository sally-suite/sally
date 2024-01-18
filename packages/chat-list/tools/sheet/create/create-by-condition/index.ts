
import sheet from '@api/sheet';
// import second from 'tes'
import instruction from './instruction.md'
import { ITool } from 'chat-list/types/plugin';
import { arrayToMarkdownTable } from 'chat-list/utils';
import { getValues } from 'chat-list/service/sheet';


const initFunc = (code: string) => {
    const fun = eval(`(function() {${code}; \n return filterSheetData;})`);
    return fun();
};
export const main = async ({ script }: { script: string }) => {
    const data = await getValues();
    const fun = initFunc(script);
    const funResult = fun(data);
    await sheet.initSheet('sheet', data[0]);
    await sheet.setValues([data[0]].concat(funResult));
    const result = arrayToMarkdownTable(funResult);
    return result;
}

export default {
    name: 'create-by-condition',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "script": {
                "type": "string",
                "description": `The code with function name:filterSheetData  `
            },
        },
        "required": ['script']
    },
    func: main
} as unknown as ITool;