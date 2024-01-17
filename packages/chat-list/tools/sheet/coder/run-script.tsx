import { ITool } from "chat-list/types/plugin";
import { buildChatMessage } from "chat-list/utils";
import CardScript from 'chat-list/components/card-script';
import React from "react";
import instruction from './promps/instruction.md';
import { publish } from 'chat-list/msb/public'

/**
 * Code generation and run it in Google Apps Script
 */
export const func = async ({ script }: { script: string }) => {
    // const code = extractCodeFromMd(script);
    return new Promise((resole, reject) => {
        if (script) {
            const msg = buildChatMessage(
                <CardScript script={script}
                    onComplete={() => {
                        resole('Task completed.')
                    }}
                    onError={(e) => {
                        reject(e)
                    }}
                />, 'card', 'assistant')
            publish(msg)
        } else {
            resole(script)
        }
    })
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
