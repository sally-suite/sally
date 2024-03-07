function getOpenAISetting(version, model) {
  if (version == 'standard' || (version == 'pro' && model == 'gpt-3.5-turbo')) {
    const scriptProperties = PropertiesService.getScriptProperties();
    const apiKey = scriptProperties.getProperty('OPENAI_API_KEY_GPT3');
    return {
      apiKey: apiKey || OPENAI_API_KEY_GPT3,
      apiHost: OPENAI_API_HOST_GPT3,
    };
  } else if (version == 'pro' && model == 'gpt-4') {
    const scriptProperties = PropertiesService.getScriptProperties();
    const apiKey = scriptProperties.getProperty('OPENAI_API_KEY_GPT4');
    return {
      apiKey: apiKey || OPENAI_API_KEY_GPT4,
      apiHost: OPENAI_API_HOST_GPT4,
    };
  }

  const apiKey = getUserProperty(USER_SET_OPENAI_API_KEY);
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
  const apiKey = getUserProperty(USER_SET_OPENAI_API_KEY);
  const apiHost = getUserProperty(USER_SET_OPENAI_API_HOST);
  return {
    apiKey: apiKey || '',
    apiHost: apiHost || OPENAI_API_HOST_OFFICIAL,
  };
}

function chatWithOpenAI(params) {
  var { messages, temperature, model, ...rest } = params;
  let apiHost, apiKey;
  const { version, state } = checkGptAccess();
  if (state === 'paid') {
    const setting = getOpenAISetting(version, model);
    apiHost = setting.apiHost;
    apiKey = setting.apiKey;
  } else if (state === 'free') {
    // check limit
    const userApiKey = getUserProperty(USER_SET_OPENAI_API_KEY);
    if (!userApiKey) {
      const cacheKey = GPT_API_LIMIT_KEY;
      const num = getUserProperty(cacheKey);
      if (Number(num) > GPT_LIMIT_NUM) {
        throw new Error(
          'Sorry! Please review your profile and Open AI Setting, check if you have reached the trial limit or if your OpenAI key has expired.'
        );
      } else {
        const setting = getOpenAISetting('standard', 'gpt-3.5-turbo');
        apiHost = setting.apiHost;
        apiKey = setting.apiKey;
      }
    } else {
      apiKey = userApiKey;
      apiHost = OPENAI_API_HOST_OFFICIAL;
    }
  }

  var openai = new OpenAIApp(apiKey, apiHost);
  var result = openai.Chat().CreateChatCompletion({
    model: model || 'gpt-3.5-turbo',
    messages: messages,
    temperature,
    ...rest,
  });
  if (result.choices.length > 0) {
    // return result.choices[0].message;
    return {
      ...result.choices[0].message,
      usage: result.usage,
    };
  } else {
    return {
      content: '',
      usage: null,
    };
  }
}

function chatWithGemini(params) {
  var { messages, temperature, model, ...rest } = params;
  const apiKey = getUserProperty(USER_SET_GEMINI_API_KEY);
  if (!apiKey) {
    throw new Error(`Sorry, you haven't set up your Gemini API Key yet.`);
  }
  const gai = new Gemini(apiKey || GEMINI_API_KEY);
  if (model === 'gemini-pro') {
    return gai.chat(params);
  } else if (model === 'gemini-pro-vision') {
    return gai.vision(params);
  }
}

function chat(params) {
  var { messages, temperature, model, ...rest } = params;
  if (model === 'gpt-3.5-turbo' || model === 'gpt-4') {
    return chatWithOpenAI(params);
  } else if (model === 'gemini-pro' || model === 'gemini-pro-vision') {
    return chatWithGemini(params);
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

function embeddingsWithOpenAI(params) {
  var { input, model } = params;
  let apiKey = getUserProperty(USER_SET_OPENAI_API_KEY);
  let openApiHost = getUserProperty(USER_SET_OPENAI_API_HOST);

  let apiHost = openApiHost || OPENAI_API_HOST_OFFICIAL;
  if (!apiKey) {
    const scriptProperties = PropertiesService.getScriptProperties();
    apiKey = scriptProperties.getProperty('OPENAI_API_KEY_GPT3');
    apiHost = OPENAI_API_HOST_GPT3;
  }

  var openai = new OpenAIApp(apiKey, apiHost);
  var result = openai.Embeddings().CreateEmbeddings({
    model: model || 'text-embedding-ada-002',
    input,
  });
  if (result.data.length > 0) {
    return result.data[0].embedding;
  } else {
    return;
  }
}
function embeddings(params) {
  var { model } = params;
  if (model === 'text-embedding-ada-002') {
    return embeddingsWithOpenAI(params);
  }
  return;
}

function testChat() {
  const messages = [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'Hello!' },
  ];
  const result = chat({ messages });
  Logger.log(result);
}
