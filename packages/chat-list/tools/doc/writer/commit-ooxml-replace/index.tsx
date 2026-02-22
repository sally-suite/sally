import { ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { getChunks, clearChunks } from '../ooxml-chunk-store';

export const main: ITool['func'] = async ({ context, old_str, expected_count }: any): Promise<any> => {
    const new_str = getChunks();
    if (!new_str) {
        return "Error: No replacement chunks found. Please call `append_ooxml_chunk` first.";
    }

    try {
        const result = await docApi.ooxmlReplace({
            old_str,
            new_str,
            expected_count
        });
        // Clear chunks after successful replacement
        clearChunks();
        return result;
    } catch (e: any) {
        return `Error: ${e.message}`;
    }
};

export default {
    "name": "commit_ooxml_replace",
    "description": "Execute the OOXML replacement using the chunks accumulated via `append_ooxml_chunk` as the new_str.",
    "parameters": {
        "type": "object",
        "properties": {
            "old_str": {
                "type": "string",
                "description": "Exact string to replace (copy from read_ooxml output, excluding line numbers)"
            },
            "expected_count": {
                "type": "integer",
                "description": "Optional: expected occurrences for validation",
                "default": null
            }
        },
        "required": ["old_str"]
    },
    func: main
} as unknown as ITool;
