
export default function funcs() {
    return [
        {
            "name": "division",
            "description": `Calculate the result of dividing a by b`,
            "parameters": {
                "type": "object",
                "properties": {
                    "a": {
                        "type": "number"
                    },
                    "b": {
                        "type": "number"
                    }
                },
                "required": [
                    "a",
                    "b"
                ]
            }
        }
    ]
}