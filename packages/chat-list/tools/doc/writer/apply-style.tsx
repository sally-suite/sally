import { ITool } from "chat-list/types/plugin";
import docApi from '@api/doc';
import { Highlighter } from 'lucide-react';
import { ParagraphRole, ParagraphStyleProps } from "chat-list/types/api/doc";

export const func = async ({ operations }: { 
    operations: { 
        anchor: string; 
        role?: ParagraphRole;
        props?: ParagraphStyleProps;
    }[] 
}) => {
    if (!docApi.executeCommands) {
        return { success: false, message: 'executeCommands API is not available on this platform' };
    }
    
    const commands = operations.map((op) => ({
        action: 'apply_style' as const,
        anchor: op.anchor,
        role: op.role,
        props: op.props
    }));
    
    const result = await docApi.executeCommands(commands);
    return result;
};

export default {
    type: 'function',
    name: 'apply_style',
    icon: Highlighter,
    description: 'Apply specific styles and formatting to paragraphs. Supports both body paragraphs (anchor "§N") and paragraphs inside table cells (anchor "T{table}-R{row}-C{col}", e.g. "T1-R0-C2" = table 1, row 0, col 2; applies to ALL paragraphs in that cell). Cell text formatting (font, size, color, bold, alignment, etc.) IS supported via cell anchors. Do NOT use this tool to change table-level styles such as borders, widths, or background (三线表); use code_interpreter for those instead. Pass an array of operations. IMPORTANT: Process at most 20 operations per call to prevent output truncation. For longer documents, split into multiple sequential calls and wait for each result before sending the next batch.',
    parameters: {
        type: 'object',
        properties: {
            operations: {
                type: 'array',
                description: 'Array of style apply operations. Max 20 per call — split into multiple calls for large documents.',
                items: {
                    type: 'object',
                    properties: {
                        anchor: {
                            type: 'string',
                            description: 'The anchor identifier(s) of the target(s). Body paragraphs: "§1", "§3,§5". Table cells: "T1-R0-C2" (table 1, row 0, col 2, both row/col 0-based) — applies the same style to all paragraphs in that cell. Comma-separated multi-anchor is supported and mixed forms work: "§1,T1-R0-C0,T1-R1-C0".'
                        },
                        role: {
                            type: 'string',
                            enum: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'title', 'subtitle', 'body', 'list_bullet', 'list_number'],
                            description: 'Word built-in style baseline to apply first, e.g. "h1", "body".'
                        },
                        props: {
                            type: 'object',
                            description: 'Fine-grained formatting attributes to override.',
                            properties: {
                                fontFamily: { type: 'string', description: 'Font family' },
                                fontSize: { type: 'number', description: 'Font size in points (pt)' },
                                bold: { type: 'boolean' },
                                italic: { type: 'boolean' },
                                underline: { type: 'boolean' },
                                color: { type: 'string', description: 'Color in #RRGGBB format' },
                                alignment: { type: 'string', enum: ['start', 'center', 'end', 'both'] },
                                spaceBefore: { type: 'number', description: 'Space before paragraph in pt' },
                                spaceAfter: { type: 'number', description: 'Space after paragraph in pt' },
                                lineSpacing: { type: 'number', description: 'Line spacing multiple, e.g., 1.5' },
                                firstLineIndent: { type: 'number', description: 'First line indent in pt. Positive for first-line indent, negative for hanging indent' },
                                leftIndent: { type: 'number', description: 'Left indent in pt' },
                                rightIndent: { type: 'number', description: 'Right indent in pt' },
                                keepWithNext: { type: 'boolean' },
                                pageBreakBefore: { type: 'boolean' }
                            }
                        }
                    },
                    required: ['anchor']
                }
            }
        },
        required: ['operations']
    },
    func
} as unknown as ITool;
