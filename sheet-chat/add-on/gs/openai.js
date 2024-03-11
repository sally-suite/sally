const OPENAI_CONFIG = {
  chat: {
    openai: {
      'gpt-3.5-turbo': 'https://api.openai.com/v1/chat/completions',
      'gpt-4': 'https://api.openai.com/v1/chat/completions',
    },
    azure: {
      'gpt-3.5-turbo':
        'https://sheet-chat-whisper.openai.azure.com/openai/deployments/gpt-35-turbo-0125/chat/completions?api-version=2024-02-15-preview',
      'gpt-4':
        'https://sheet-chat-gpt4.openai.azure.com/openai/deployments/gpt-4-1106-preview/chat/completions?api-version=2023-07-01-preview',
    },
    sheet_chat: {
      'gpt-3.5-turbo': 'https://www.sheet-chat.site/api/chat_proxy',
      'gpt-4': 'https://www.sheet-chat.site/api/chat_proxy',
    },
    ioii: {
      'gpt-3.5-turbo': 'https://api.ioii.cn/v1/chat/completions',
      'gpt-4': 'https://api.ioii.cn/v1/chat/completions',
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
  embeddings: {
    openai: {
      'text-embedding-ada-002': 'https://api.openai.com/v1/embeddings',
    },
    azure: {
      'text-embedding-ada-002':
        'https://sheet-chat-whisper.openai.azure.com/openai/deployments/text-embedding-ada/embeddings?api-version=2023-05-15',
    },
    sheet_chat: {
      'gpt-3.5-turbo': 'https://www.sheet-chat.site/api/embeddings',
      'gpt-4': 'https://www.sheet-chat.site/api/embeddings',
    },
    ioii: {
      'gpt-3.5-turbo': 'https://api.ioii.cn/v1/embeddings',
      'gpt-4': 'https://api.ioii.cn/v1/embeddings',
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
    } else if (api_host.indexOf('sheet-chat.site') > 0) {
      this.endpoint = 'sheet_chat';
      this.connect = this.buildSheetChatOpenAIConnect(
        this.api_key,
        this.api_host
      );
    } else if (api_host.indexOf('openai.azure.com') > 0) {
      this.endpoint = 'azure';
      this.connect = this.buildAzureOpenAIConnect(this.api_key, this.api_host);
    } else if (api_host.indexOf('api.ioii.cn') > 0) {
      this.endpoint = 'ioii';
      this.connect = this.buildOpenAIConnect(this.api_key, this.api_host);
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
  buildSheetChatOpenAIConnect(api_key, api_host) {
    return function connect(options) {
      var { url } = options;
      var opt = {
        method: options.method,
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
      constructor(connect, endpoint) {
        this.connect = connect;
        this.endpoint = endpoint;
      }
      CreateEmbeddings(params = {}) {
        if (!!params) {
          if (params.model == undefined) {
            throw new Error('Set CreateEmbeddings params.model');
          }
          if (params.input == undefined) {
            throw new Error('Set CreateEmbeddings params.input');
          }
          const url = OPENAI_CONFIG.embeddings[this.endpoint][params.model];
          Logger.log(url);
          var options = {
            method: 'POST',
            contentType: 'application/json',
            url,
            payload: params,
          };
          return this.connect(options);
        } else {
          throw new Error('Set CreateEmbeddings params');
        }
      }
    }
    return new Embeddings(this.connect, this.endpoint);
  }
}
