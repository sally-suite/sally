import { ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import CardScript from 'chat-list/components/card-script';
import React from "react";
import instruction from './promps/instruction.md';
// import { publish } from 'chat-list/msb/public'
// import sheetService from '@api/sheet';

/**
 * Code generation and run it in Google Apps Script
 */
export const func = async ({ script }: { script: string }) => {
    // const code = extractCodeFromMd(script);
    if (script) {
        return buildChatMessage(
            <CardScript script={script} />, 'card', 'assistant', null, [], 'Task complete, the script have generated and you can run it.')

    } else {
        return 'Sorry! I can not generate the script code';
    }
}


export default {
    type: 'function',
    name: 'run_script',
    description: instruction,
    parameters: {
        "type": "object",
        "properties": {
            "script": {
                "type": "string",
                "description": `The Google Apps Script code `
            },
        },
        "required": ['script']
    },
    func
} as unknown as ITool;
