
export default function funcs() {
    return [
        {
            "name": "sum",
            "description": `Calculate the sum of the input numbers`,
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