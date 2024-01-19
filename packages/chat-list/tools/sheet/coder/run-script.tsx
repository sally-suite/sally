import { ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import CardScript from 'chat-list/components/card-script';
import React from "react";
import instruction from './promps/instruction.md';
// import { publish } from 'chat-list/msb/public'

/**
 * Code generation and run it in Google Apps Script
 */
export const func = async ({ script }: { script: string }) => {
    // const code = extractCodeFromMd(script);
    if (script) {
        return buildChatMessage(
            <CardScript script={script} />, 'card', 'assistant', null, null, 'Task complete.')
    }
    return 'Sorry, I can\'t generate the code for you.';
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
