import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { IDocCommand } from 'chat-list/types/api/doc';

export const main: ITool['func'] = async ({ commands }: { commands: IDocCommand[] }): Promise<any> => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    return await docApi.executeCommands(commands);
};

export default {
    "name": "execute_commands",
    "description": "Execute multiple document modification commands in a single batch operation. NOTE: For single operations, consider using the individual tools: change_style, insert_after, delete_element, replace_cell, add_comment. Use this batch tool when you need to perform multiple operations at once. Commands support replace_text, change_style, insert_after, delete, replace_cell, and add_comment.",
    "parameters": {
        "type": "object",
        "properties": {
            "commands": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": ["replace_text", "change_style", "insert_after", "delete", "replace_cell", "add_comment"]
                        },
                        "anchor": {
                            "type": "string",
                            "description": "The anchor of the paragraph or cell, e.g., '§1', '§2-R1'"
                        },
                        "new_text": {
                            "type": "string",
                            "description": "REQUIRED for replace_text and replace_cell. It MUST contain the FULL updated content of the target paragraph or cell, including all unmodified parts, to prevent data loss."
                        },
                        "new_style": {
                            "type": "string",
                            "description": "Required for change_style (e.g., 'H1', 'P')"
                        },
                        "style": {
                            "type": "string",
                            "description": "Required for insert_after (e.g., 'H1', 'P')"
                        },
                        "text": {
                            "type": "string",
                            "description": "Required for insert_after and add_comment. For add_comment, this is the text to search and annotate."
                        },
                        "comment": {
                            "type": "string",
                            "description": "Required for add_comment. The comment content to add."
                        },
                        "col": {
                            "type": "number",
                            "description": "Required for replace_cell, 0-based column index"
                        }
                    },
                    "required": ["action", "anchor"]
                },
                "description": "List of commands to execute. Each command must have an action and an anchor."
            }
        },
        "required": ["commands"]
    },
    func: main
} as unknown as ITool;
