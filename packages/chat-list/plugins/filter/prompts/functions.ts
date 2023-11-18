import { colors } from 'chat-list/data/templates/colors'
export default function funcs() {
    return [
        {
            "name": "highlightRowsWithColor",
            "description": `Flter out the data rows that need to be highlighted, as well as the colour of the highlight.`,
            "parameters": {
                "type": "object",
                "properties": {
                    "condition": {
                        "type": "string",
                        "description": `filter condition`
                    },
                    "color": {
                        "type": "string",
                        "description": `highlight color, here are colors can select:${colors.join(',')},color does not repeat `
                    }
                },
                "required": [
                    "functionCode"
                ],
                "additionalProperties": true
            }
        },
        {
            "name": "clearHighlightRows",
            "description": `Clear all hightlight rows`,
            "parameters": {
                "type": "object",
                "properties": {
                    "rows": {
                        "type": "array",
                        "description": `row number to clear`,
                        "items": {
                            "type": "number"
                        }
                    }
                },
                "additionalProperties": true
            }
        }
    ]
}