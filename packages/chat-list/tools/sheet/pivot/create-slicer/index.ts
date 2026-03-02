import sheetApi from '@api/sheet';
import { ChatState, ITool } from 'chat-list/types/plugin';

interface ICreateSlicerParams {
    pivot_table_name: string;
    pivot_sheet_name: string;
    field_name: string;
    slicer_name?: string;
    target_sheet_name?: string;
    position?: {
        left?: number;
        top?: number;
    };
    context?: ChatState;
}

export async function func(args: ICreateSlicerParams & { [x: string]: unknown }) {
    const {
        pivot_table_name,
        pivot_sheet_name,
        field_name,
        slicer_name,
        position,
        target_sheet_name
    } = args;

    const res = await sheetApi.createSlicer({
        pivotTableName: pivot_table_name,
        pivotSheetName: pivot_sheet_name,
        fieldName: field_name,
        slicerName: slicer_name,
        position,
        targetSheetName: target_sheet_name
    });

    if (res) {
        let result = `Slicer created successfully for field "${field_name}" on pivot table "${pivot_table_name}"`;
        if (res.slicerName) {
            result += `\n\nSlicer name: ${res.slicerName}`;
        }
        if (res.position) {
            result += `\n\nPosition: left=${res.position.left}px, top=${res.position.top}px`;
        }
        return "Task done, " + result;
    }
    return "Task done,";
}

export default {
    "type": "function",
    "name": "create_slicer",
    "description": "Create a slicer for a pivot table to enable interactive filtering. Slicers provide visual buttons to filter pivot table data by specific field values.",
    "tip": "Create a slicer to filter pivot table data interactively.",
    "parameters": {
        "type": "object",
        "properties": {
            "pivot_table_name": {
                "type": "string",
                "description": "Name of the pivot table to create the slicer for."
            },
            "pivot_sheet_name": {
                "type": "string",
                "description": "Name of the sheet containing the pivot table."
            },
            "field_name": {
                "type": "string",
                "description": "Name of the field (column) to create the slicer for. This should be one of the fields in the pivot table (row, column, or filter field)."
            },
            "slicer_name": {
                "type": "string",
                "description": "Optional custom name for the slicer. If not provided, a default name will be generated."
            },
            "target_sheet_name": {
                "type": "string",
                "description": "Optional name of the sheet where the slicer will be created. If not provided, it will be created on the sheet containing the pivot table."
            },
            "layout":{
                "type": "string",
                "description": "Optional layout for the slicer. Can be 'vertical' or 'horizontal'. Default is 'vertical'.",
            },
            "position": {
                "type": "object",
                "description": "Optional position to place the slicer on the sheet.",
                "properties": {
                    "left": {
                        "type": "number",
                        "description": "Left position in pixels from the left edge of the sheet."
                    },
                    "top": {
                        "type": "number",
                        "description": "Top position in pixels from the top edge of the sheet."
                    }
                }
            }
        },
        "required": [
            "pivot_table_name",
            "pivot_sheet_name",
            "field_name"
        ]
    },
    func
} as ITool;
