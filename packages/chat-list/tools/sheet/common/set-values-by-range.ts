import { setValuesByRange } from 'chat-list/service/sheet';
import { ITool } from 'chat-list/types/plugin';

export async function main({ sheet_name, range, values }: { sheet_name: string, range: string, values: string[][] }) {
    await setValuesByRange(values, range, 0, 0, 0, sheet_name);
    return `Successfully updated data in range: ${range} ${sheet_name ? 'of sheet ' + sheet_name : ''}`;
}

export default {
    "type": 'function',
    "name": "set_values_by_range",
    "description": `Set values or formulas to a specific range in a sheet.`,
    "parameters": {
        "type": "object",
        "properties": {
            "sheet_name": {
                "type": "string",
                "description": `Sheet name`
            },
            "range": {
                "type": "string",
                "description": `Range address, e.g., 'A1:B10' or starting cell 'A1'`
            },
            "values": {
                "type": "array",
                "description": `2D array of values or formulas (starting with '=')`,
                "items": {
                    "type": "array",
                    "items": {
                        "type": "string"
                    }
                }
            }
        },
        "required": [
            "range",
            "values"
        ]
    },
    func: main
} as ITool;
