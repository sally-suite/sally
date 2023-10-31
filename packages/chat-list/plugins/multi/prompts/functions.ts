
export default function funcs() {
    return [
        {
            "name": "multi",
            "description": `Calculate the result of multiplying two numbers`,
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