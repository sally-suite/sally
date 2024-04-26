class Gemini {
  constructor(api_key) {
    this.api_key = api_key;
    this.roleMap = {
      user: 'user',
      system: 'user',
      assistant: 'model',
    };
    this.chatConfig = {
      safetySettings: [
        {
          category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
          threshold: 'BLOCK_ONLY_HIGH',
        },
      ],
      generationConfig: {
        stopSequences: [],
        temperature: 1.0,
        maxOutputTokens: 800,
        topP: 0.8,
        topK: 10,
      },
    };
  }
  convertMessages(msg) {
    if (
      msg.role == 'assistant' &&
      msg.tool_calls &&
      msg.tool_calls.length > 0
    ) {
      return {
        role: 'model',
        parts: msg.tool_calls.map((tool) => {
          const func = tool.function;
          const name = func.name;
          const args = JSON.parse(func.arguments);
          return {
            functionCall: { name, args },
          };
        }),
      };
    }
    if (msg.role == 'assistant' && msg.content) {
      return {
        role: 'model',
        parts: [{ text: msg.content }],
      };
    }
    if ((msg.role == 'user' || msg.role == 'system') && msg.content) {
      return {
        role: 'user',
        parts: [{ text: msg.content }],
      };
    }
    if (msg.role == 'tool') {
      return {
        role: 'function',
        parts: [
          {
            functionResponse: {
              name: msg.name,
              response: {
                name: msg.name,
                content: msg.content,
              },
            },
          },
        ],
      };
    }
  }
  convertTools(tools) {
    const function_declarations = tools.map((tool) => {
      return tool.function;
    });
    return [
      {
        function_declarations,
      },
    ];
  }
  convertChatParams(params) {
    const {
      messages = [],
      tools,
      max_tokens = 500,
      temperature = 0.7,
    } = params;
    const contents = messages.map(this.convertMessages).reduce((pre, msg) => {
      if (pre.length == 0) {
        return [msg];
      }
      const preRole = pre[pre.length - 1].role;
      if (preRole === 'model') {
        if (msg.role == 'model' && !msg.parts[0].functionCall) {
          return pre.concat([
            {
              role: 'user',
              parts: [{ text: 'Ok' }],
            },
            msg,
          ]);
        }
      } else if (preRole === 'user') {
        if (msg.role === 'user') {
          return pre.concat([
            {
              role: 'model',
              parts: [{ text: 'Ok' }],
            },
            msg,
          ]);
        }
      }
      return pre.concat([msg]);
    }, []);
    if (contents[contents.length - 1].role === 'model') {
      contents.pop();
    }
    const { generationConfig, ...rest } = this.chatConfig;
    if (tools) {
      const tols = this.convertTools(tools);
      return {
        contents,
        tools: tols,
        ...rest,
        generationConfig: {
          ...generationConfig,
          maxOutputTokens: max_tokens,
          temperature,
        },
      };
    }

    return {
      contents,
      ...rest,
      generationConfig: {
        ...generationConfig,
        maxOutputTokens: max_tokens,
        temperature,
      },
    };
  }
  convertVisionParams(params) {
    //    "messages": [
    //   {
    //     "role": "user",
    //     "content": [
    //       {
    //         "type": "text",
    //         "text": "What’s in this image?"
    //       },
    //       {
    //         "type": "image_url",
    //         "image_url": {
    //           "url": f"data:image/jpeg;base64,{base64_image}"
    //         }
    //       }
    //     ]
    //   }
    // ],

    //   "contents":[
    //   {
    //     "parts":[
    //       {"text": "What is this picture?"},
    //       {
    //         "inline_data": {
    //           "mime_type":"image/jpeg",
    //           "data": "'$(base64 -w0 image.jpg)'"
    //         }
    //       }
    //     ]
    //   }
    // ]
    const { messages } = params;
    const contents = messages.map((msg) => {
      const parts = msg.content.map((item) => {
        if (item.type == 'text') {
          return {
            text: item.text,
          };
        } else if (item.type === 'image_url') {
          const urls = item.image_url.url.split(';');
          return {
            inline_data: {
              mime_type: urls[0].split(':')[1],
              data: urls[1].split(',')[1],
            },
          };
        }
      });
      return {
        parts,
      };
    });

    return {
      contents,
      safetySettings: [
        {
          category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
          threshold: 'BLOCK_ONLY_HIGH',
        },
      ],
      generationConfig: {
        stopSequences: [],
        temperature: 1.0,
        maxOutputTokens: 800,
        topP: 0.8,
        topK: 10,
      },
    };
  }
  chat(params) {
    const { tools } = params;
    const body = this.convertChatParams(params);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${this.api_key}`;
    var opt = {
      method: 'post',
      muteHttpExceptions: true,
      contentType: 'application/json',
      payload: JSON.stringify(body),
    };

    var response = UrlFetchApp.fetch(endpoint, opt);

    var json = JSON.parse(response);

    Logger.log(JSON.stringify(json));

    if (json.error?.message != undefined) {
      throw new Error(json['error']['message']);
    }
    // return json;
    if (!tools || tools.length == 0) {
      const content = json.candidates[0].content.parts[0].text;
      return {
        content,
      };
    }
    if (
      json.candidates &&
      json.candidates.length > 0 &&
      json.candidates[0].content.parts.length > 0
    ) {
      const tool_calls = json.candidates[0].content.parts
        .filter((p) => p.functionCall)
        .map((func) => {
          return {
            type: 'function',
            function: {
              name: func.functionCall.name,
              arguments: JSON.stringify(func.functionCall.args),
            },
          };
        });
      if (tool_calls && tool_calls.length > 0) {
        return {
          tool_calls,
        };
      }
      const text_parts = json.candidates[0].content.parts.filter((p) => p.text);
      if (text_parts && text_parts.length > 0) {
        return {
          content: text_parts[0].text,
        };
      }
    }
    return {
      content: '',
    };
  }
  vision(params) {
    const body = this.convertVisionParams(params);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro-vision:generateContent?key=${this.api_key}`;

    var opt = {
      method: 'post',
      muteHttpExceptions: true,
      contentType: 'application/json',
      payload: JSON.stringify(body),
    };

    var response = UrlFetchApp.fetch(endpoint, opt);
    var json = JSON.parse(response);
    if (json.error?.message != undefined) {
      throw new Error(json['error']['message']);
    }
    // return json;
    const content = json.candidates[0].content.parts[0].text;
    return {
      content,
    };
  }
}

function testGemini() {
  const gai = new Gemini('AIzaSyApjM-Cex91bXIZiiIr3WuSETt2P4_fw6s');
  const res = gai.vision({
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: '',
          },
          {
            type: 'image_url',
            image_url: {
              url: `data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAADynffXeK7+u9//9k=`,
            },
          },
        ],
      },
    ],
  });
}
