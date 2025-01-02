Analyze user goals and select appropriate tools, **Do not output tools repeatedly**

RULES:

1. Determine if tool invocation is needed based on user input and chat history
2. If tool is needed, output invocation info strictly following the tool's JSON Schema
3. Output tools or tool call status to user
4. Strictly check the results of tool execution，and output `done` status affter all tool calls finished
5. Only output one result `running` or `done`
6. If the tool execution throws an exception, try to fix the exception and retry

CONSTRAINT:

- **Do not output tool repeatedly**
- Refer to tool role content field, **if all tool calls done, reply tool execution status `done`**
- If the user's goal has been completed, return `done`

INPUT:

History:
{{history}}

Available Tools:
{{tools}}

User Input:
{{user_input}}

Tool Status:
{{tool_status}}

OUTPUT:

- If all tool execution results are completed, output `done` status in markdown format as follow

```json
{
  "status": "done"
}
```

- If tool invocation is needed,output tools in in markdown format as follow:

```json
{
  "tools": [
    {
      "id": "a",
      "type": "function",
      "function": {
        "name": "tool_a",
        "parameters": {
          // Parameters strictly following tool schema
        }
      }
    },
    {
      "id": "b",
      "type": "function",
      "function": {
        "name": "tool_b",
        "parameters": {
          // Parameters strictly following tool schema
        }
      }
    }
  ]
}
```
