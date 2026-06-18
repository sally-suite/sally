import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { IDocCommand } from 'chat-list/types/api/doc';

export const main: ITool['func'] = async ({ commands }: { commands: IDocCommand[] }): Promise<any> => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    const result = await docApi.executeCommands(commands);

    const altersStructure = commands.some((cmd: any) => {
        if (cmd.action === 'insert_element' || cmd.action === 'delete') return true;
        if (cmd.action === 'replace_text' && cmd.new_text && cmd.new_text.includes('\n')) return true;
        return false;
    });

    if (result.success && altersStructure) {
        result.message = (result.message || '') + '\n\nIMPORTANT: The document anchors may have changed. You MUST call read_document or get_document_map to refresh the anchors before the next operation.';
    }
    return result;
};

export default {
    "name": "execute_commands",
    "description": "Execute multiple document modification commands in a single batch operation. NOTE: For single operations, consider using the individual tools: apply_style, insert_element, delete_element, replace_cell, add_comment. Use this batch tool when you need to perform multiple operations at once. Commands support replace_text, apply_style, insert_element, delete, replace_cell, and add_comment. IMPORTANT: Process at most 20 commands per call to prevent output truncation. For long documents with many operations, split into multiple sequential calls and wait for each result before sending the next batch.",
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
                            "enum": ["replace_text", "apply_style", "insert_element", "delete", "replace_cell", "add_comment"]
                        },
                        "anchor": {
                            "type": "string",
                            "description": "The anchor of the paragraph or table, e.g., '§1', '§2' for paragraphs, 'T1' for tables, 'T1-R0' for table cells. Supports comma-separated multi-anchor: '§1,§3,§5' applies the exact same operation to all listed paragraphs, reducing total command count."
                        },
                        "new_text": {
                            "type": "string",
                            "description": "REQUIRED for replace_text and replace_cell. It MUST contain the FULL updated content of the target paragraph or cell, including all unmodified parts, to prevent data loss."
                        },
                        "role": {
                            "type": "string",
                            "enum": ["h1", "h2", "h3", "h4", "h5", "h6", "title", "subtitle", "body", "list_bullet", "list_number"],
                            "description": "Optional. Word built-in style baseline to apply first, e.g. 'h1', 'body'."
                        },
                        "props": {
                            "type": "object",
                            "description": "Optional. Fine-grained formatting attributes to override. Use this for specific styling.",
                            "properties": {
                                "fontFamily": { "type": "string" },
                                "fontSize": { "type": "number", "description": "Font size in pt" },
                                "bold": { "type": "boolean" },
                                "italic": { "type": "boolean" },
                                "underline": { "type": "boolean" },
                                "color": { "type": "string", "description": "Color in #RRGGBB format" },
                                "alignment": { "type": "string", "enum": ["start", "center", "end", "both"] },
                                "spaceBefore": { "type": "number" },
                                "spaceAfter": { "type": "number" },
                                "lineSpacing": { "type": "number" },
                                "firstLineIndent": { "type": "number" },
                                "leftIndent": { "type": "number" },
                                "rightIndent": { "type": "number" },
                                "keepWithNext": { "type": "boolean" },
                                "pageBreakBefore": { "type": "boolean" }
                            }
                        },
                        "style": {
                            "type": "string",
                            "description": "Required for insert_element (e.g., 'H1', 'P')"
                        },
                        "text": {
                            "type": "string",
                            "description": "Required for insert_element and add_comment. For add_comment, this is the text to search and annotate."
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
