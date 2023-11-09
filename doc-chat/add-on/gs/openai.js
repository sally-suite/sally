const OPENAI_CONFIG = {
  chat: {
    openai: {
      'gpt-3.5-turbo': 'https://api.openai.com/v1/chat/completions',
      'gpt-4': 'https://api.openai.com/v1/chat/completions',
    },
    azure: {
      'gpt-3.5-turbo':
        'https://sheet-chat-whisper.openai.azure.com/openai/deployments/chat/chat/completions?api-version=2023-07-01-preview',
      'gpt-4':
        'https://sheet-chat-gpt4.openai.azure.com/openai/deployments/sheet-chat-gpt4-23k/chat/completions?api-version=2023-07-01-preview',
    },
  },
  audio: {
    openai: {
      'whisper-1': 'https://api.openai.com/v1/audio/translations',
    },
    azure: {
      'whisper-1':
        'https://sheet-chat-whisper.openai.azure.com/openai/deployments/speech-to-text/audio/translations?api-version=2023-09-01-preview',
    },
  },
};

class OpenAIApp {
  constructor(api_key, api_host = 'https://api.openai.com') {
    this.api_key = api_key;
    this.api_host = api_host;
    if (!api_host || api_host.indexOf('api.openai.com') > 0) {
      this.endpoint = 'openai';
      this.connect = this.buildOpenAIConnect(this.api_key, this.api_host);
    } else if (api_host.indexOf('openai.azure.com') > 0) {
      this.endpoint = 'azure';
      this.connect = this.buildAzureOpenAIConnect(this.api_key, this.api_host);
    }
  }
  buildAzureOpenAIConnect(api_key, api_host) {
    return function connect(options) {
      var { url } = options;
      var opt = {
        method: options.method,
        headers: {
          'api-key': api_key,
        },
        muteHttpExceptions: true,
        ...options,
      };
      if (
        opt.method == 'POST' &&
        opt.contentType == 'application/json' &&
        !!opt.payload
      ) {
        opt.payload = JSON.stringify(opt.payload);
      }
      var response = UrlFetchApp.fetch(url, opt);
      var json = JSON.parse(response);
      if (json.error?.message != undefined) {
        throw new Error(json['error']['message']);
      }
      return json;
    };
  }
  buildOpenAIConnect(api_key, api_host) {
    return function connect(options) {
      var { url } = options;
      var opt = {
        method: 'post',
        headers: {
          Authorization: 'Bearer ' + api_key,
        },
        muteHttpExceptions: true,
        ...options,
      };
      if (
        opt.method == 'POST' &&
        opt.contentType == 'application/json' &&
        !!opt.payload
      ) {
        opt.payload = JSON.stringify(options.payload);
      }
      var response = UrlFetchApp.fetch(url, opt);
      var json = JSON.parse(response);
      if (json.error?.message != undefined) {
        throw new Error(json['error']['message']);
      }
      return json;
    };
  }
  Models() {
    class Models {
      constructor(connect) {
        this.connect = connect;
      }
      ListModels() {
        var options = {
          method: 'GET',
          url: 'models',
        };
        return this.connect(options);
      }
      RetrieveModel(params = {}) {
        if (!!params) {
          if (params.model == undefined) {
            throw new Error('Set RetrieveModel params.model');
          }
          var options = {
            method: 'GET',
            url: `models/${params.model}`,
          };
          return this.connect(options);
        } else {
          throw new Error('Set RetrieveModel params');
        }
      }
    }
    return new Models(this.connect);
  }
  Completions() {
    class Completions {
      constructor(connect) {
        this.connect = connect;
      }
      CreateCompletion(params = {}) {
        if (!!params) {
          if (params.model == undefined) {
            throw new Error('Set CreateCompletion params.model');
          }
          var options = {
            method: 'POST',
            url: 'completions',
            // url: this.endpoint == 'azure' ? 'chat/completions?api-version=2023-07-01-preview' : 'completions',
            contentType: 'application/json',
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateCompletion params');
        }
      }
    }
    return new Completions(this.connect);
  }
  Edits() {
    class Edits {
      constructor(connect) {
        this.connect = connect;
      }
      CreateEdit(params = {}) {
        if (!!params) {
          if (params.model == undefined) {
            throw new Error('Set CreateEdit params.model');
          }
          if (params.instruction == undefined) {
            throw new Error('Set CreateEdit params.instruction');
          }
          var options = {
            method: 'POST',
            url: 'completions',
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateEdit params');
        }
      }
    }
    return new Edits(this.connect);
  }
  Images() {
    class Images {
      constructor(connect) {
        this.connect = connect;
      }
      CreateImage(params = {}) {
        if (!!params) {
          if (params.prompt == undefined) {
            throw new Error('Set CreateImage params.prompt');
          }
          var options = {
            method: 'POST',
            url: 'images/generations',
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateImage params');
        }
      }
      CreateImageEdit(params = {}) {
        if (!!params) {
          if (params.image == undefined) {
            throw new Error('Set CreateImageEdit params.image');
          }
          if (params.prompt == undefined) {
            throw new Error('Set CreateImageEdit params.prompt');
          }
          var options = {
            method: 'POST',
            url: 'images/edits',
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateImageEdit params');
        }
      }
      CreateImageVariation(params = {}) {
        if (!!params) {
          if (params.image == undefined) {
            throw new Error('Set CreateImageVariation params.image');
          }
          var options = {
            method: 'POST',
            url: 'images/variations',
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateImageVariation params');
        }
      }
    }
    return new Images(this.connect);
  }
  Chat() {
    class Chat {
      constructor(connect, endpoint) {
        this.endpoint = endpoint;
        this.connect = connect;
      }
      CreateChatCompletion(params = {}) {
        if (!!params) {
          if (params.model == undefined) {
            throw new Error('Set CreateChatCompletion params.model');
          }
          if (params.messages == undefined) {
            throw new Error('Set CreateChatCompletion params.messages');
          }
          const { model } = params;
          const url = OPENAI_CONFIG.chat[this.endpoint][model];
          var options = {
            method: 'POST',
            contentType: 'application/json',
            url,
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateChatCompletion params');
        }
      }
    }
    return new Chat(this.connect, this.endpoint);
  }
  Moderations() {
    class Moderations {
      constructor(connect) {
        this.connect = connect;
      }
      CreateModeration(params = {}) {
        if (!!params) {
          if (params.input == undefined) {
            throw new Error('Set CreateModeration params.input');
          }
          var options = {
            method: 'POST',
            url: 'moderations',
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateModeration params');
        }
      }
    }
    return new Moderations(this.connect);
  }
  Finetunes() {
    class Finetunes {
      constructor(connect) {
        this.connect = connect;
      }
      CreateFinetune(params = {}) {
        if (!!params) {
          if (params.training_file == undefined) {
            throw new Error('Set CreateFinetune params.training_file');
          }
          var options = {
            method: 'POST',
            url: 'fine-tunes',
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateFinetune params');
        }
      }
      ListFinetunes() {
        var options = {
          method: 'GET',
          url: 'fine-tunes',
        };
        return this.connect(options);
      }
      RetrieveFinetune(params = { fine_tune_id: string }) {
        if (!!params) {
          if (params.training_file == undefined) {
            throw new Error('Set CreateFinetune params.training_file');
          }
          var options = {
            method: 'GET',
            url: `fine-tunes/${params.fine_tune_id}`,
          };
          return this.connect(options);
        } else {
          throw new Error('Set RetrieveFinetune params');
        }
      }
      CancelFinetune(params = { fine_tune_id: string }) {
        if (!!params) {
          if (params.training_file == undefined) {
            throw new Error('Set CreateFinetune params.training_file');
          }
          var options = {
            method: 'POST',
            url: `fine-tunes/${params.fine_tune_id}/cancel`,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CancelFinetune params');
        }
      }
      ListFinetuneEvents(
        params = { fine_tune_id: string, payload: { stream: bool } }
      ) {
        if (!!params) {
          if (params.fine_tune_id == undefined) {
            throw new Error('Set ListFinetuneEvents params.fine_tune_id');
          }
          var options = {
            method: 'POST',
            url: `fine-tunes/${params.fine_tune_id}/events`,
            payload: params.payload,
          };
          return this.connect(options);
        } else {
          throw new Error('Set ListFinetuneEvents params');
        }
      }
      DeleteFinetuneModel(params = { model: string }) {
        if (!!params) {
          if (params.model == undefined) {
            throw new Error('Set DeleteFinetuneModel params.model');
          }
          var options = {
            method: 'DELETE',
            url: `models/${params.model}`,
          };
          return this.connect(options);
        } else {
          throw new Error('Set DeleteFinetuneModel params');
        }
      }
    }
    return new Finetunes(this.connect);
  }
  Files() {
    class Files {
      constructor(connect) {
        this.connect = connect;
      }
      ListFiles() {
        var options = {
          method: 'GET',
          url: 'files',
        };
        return this.connect(options);
      }
      UploadFile(params = {}) {
        if (!!params) {
          if (params.file == undefined) {
            throw new Error('Set UploadFile params.file');
          }
          if (params.purpose == undefined) {
            throw new Error('Set UploadFile params.purpose');
          }
          var options = {
            method: 'POST',
            url: 'files',
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set UploadFile params');
        }
      }
      DeleteFile(params = { file_id: string }) {
        if (!!params) {
          if (params.file_id == undefined) {
            throw new Error('Set DeleteFile params.file_id');
          }
          var options = {
            method: 'DELETE',
            url: `files/${params.file_id}`,
          };
          return this.connect(options);
        } else {
          throw new Error('Set DeleteFile params');
        }
      }
      RetrieveFile(params = { file_id: string }) {
        if (!!params) {
          if (params.file_id == undefined) {
            throw new Error('Set RetrieveFile params.file_id');
          }
          var options = {
            method: 'GET',
            url: `files/${params.file_id}`,
          };
          return this.connect(options);
        } else {
          throw new Error('Set RetrieveFile params');
        }
      }
      RetrieveFileContent(params = { file_id: string }) {
        if (!!params) {
          if (params.file_id == undefined) {
            throw new Error('Set RetrieveFileContent params.file_id');
          }
          var options = {
            method: 'GET',
            url: `files/${params.file_id}/content`,
          };
          return this.connect(options);
        } else {
          throw new Error('Set RetrieveFileContent params');
        }
      }
    }
    return new Files(this.connect);
  }
  Audio() {
    class Audio {
      constructor(connect, endpoint) {
        this.endpoint = endpoint;
        this.connect = connect;
      }
      CreateTranscription(params = {}) {
        if (!!params) {
          if (params.file == undefined) {
            throw new Error('Set CreateTranscription params.file');
          }
          if (params.model == undefined) {
            throw new Error('Set CreateTranscription params.model');
          }
          const { model } = params;
          const url = OPENAI_CONFIG.audio[this.endpoint][model];
          var options = {
            method: 'post',
            url,
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateTranscription params');
        }
      }
      CreateTranslation(params = {}) {
        if (!!params) {
          if (params.file == undefined) {
            throw new Error('Set CreateTranslation params.file');
          }
          if (params.model == undefined) {
            throw new Error('Set CreateTranslation params.model');
          }
          var options = {
            method: 'POST',
            url: 'audio/translations',
            payload: params,
            contentType: 'application/form-data',
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateTranslation params');
        }
      }
    }
    return new Audio(this.connect, this.endpoint);
  }
  Embeddings() {
    class Embeddings {
      constructor(connect) {
        this.connect = connect;
      }
      CreateEmbeddings(params = {}) {
        if (!!params) {
          if (params.model == undefined) {
            throw new Error('Set CreateEmbeddings params.model');
          }
          if (params.input == undefined) {
            throw new Error('Set CreateEmbeddings params.input');
          }
          var options = {
            method: 'POST',
            url: 'embeddings',
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateEmbeddings params');
        }
      }
    }
    return new Embeddings(this.connect);
  }
}

function getOpenAISetting(gpt, model) {
  if (gpt == 1) {
    return {
      apiKey: model === 'gpt-3.5-turbeo' ? OPENAI_API_KEY : OPENAI_API_KEY_GPT4,
      apiHost:
        model === 'gpt-3.5-turbeo' ? OPENAI_API_HOST : OPENAI_API_HOST_GPT4,
    };
  }
  const apiKey = getUserProperty('OPENAI_API_KEY');
  // const apiHost = getUserProperty('OPENAI_API_HOST');
  return {
    apiKey: apiKey || '',
    apiHost: OPENAI_API_HOST_OFFICIAL,
  };
}

function getOpenAIAudioSetting(gpt) {
  if (gpt == 1) {
    return {
      apiKey: OPENAI_API_KEY,
      apiHost: OPENAI_API_HOST,
    };
  }
  const apiKey = getUserProperty('OPENAI_API_KEY');
  // const apiHost = getUserProperty('OPENAI_API_HOST');
  return {
    apiKey: apiKey || '',
    apiHost: OPENAI_API_HOST_OFFICIAL,
  };
}

function chat(params) {
  const { allowed, gpt } = checkGptAccess();
  if (!allowed) {
    throw new Error(
      'Sorry! Please review your profile and Open AI Setting, check if you have reached the trial limit or if your OpenAI key has expired.'
    );
  }
  var { messages, temperature, model, ...rest } = params;

  const { apiHost, apiKey } = getOpenAISetting(gpt, model);
  var openai = new OpenAIApp(apiKey, apiHost);
  var result = openai.Chat().CreateChatCompletion({
    model: model || 'gpt-3.5-turbo',
    messages: messages,
    temperature,
    ...rest,
  });
  if (result.choices.length > 0) {
    return result.choices[0].message;
  } else {
    return {
      content: '',
    };
  }
}

function speechToText(audioData) {
  const { allowed, gpt } = checkGptAccess();
  if (!allowed) {
    throw new Error('Sorry! Please check your profile or Open AI Setting;');
  }
  const { apiHost, apiKey } = getOpenAIAudioSetting(gpt);

  var openai = new OpenAIApp(apiKey, apiHost);
  var file = base64ToFile(audioData, 'audio/wav', 'audio');
  var result = openai.Audio().CreateTranscription({
    file: file,
    model: 'whisper-1',
  });
  return result.text || '';
}

function completions(params) {
  const { allowed, gpt } = checkGptAccess();
  if (!allowed) {
    throw new Error('Sorry! Please check your profile or Open AI Setting;');
  }
  const { apiHost, apiKey } = getOpenAISetting(gpt);

  var openai = new OpenAIApp(apiKey, apiHost);
  var { prompt, temperature, model, ...rest } = params;
  var result = openai.Completions().CreateCompletion({
    model: model || 'text-davinci-003',
    prompt,
    temperature,
    ...rest,
  });
  if (result.choices.length > 0) {
    return result.choices[0].text;
  } else {
    return '';
  }
}

function testChat() {
  const messages = [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'Hello!' },
  ];
  const result = chat({ messages });
  Logger.log(result);
}
