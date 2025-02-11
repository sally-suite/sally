function getOpenAISetting() {
  const apiKey = getUserProperty(SHEET_CHAT_OPENAI_API_KEY);
  return {
    apiKey,
    apiHost: SHEET_CHAT_OPENAI_API_URL,
  };
}

function getModelSetting() {
  const provider = getUserProperty(USER_SET_AI_PROVIDER);
  // Logger.log(provider);
  const apiKey = getUserProperty(`${USER_SET_MODEL_API_KEY}_${provider}`);
  // Logger.log(apiKey);
  const apiHost = getUserProperty(`${USER_SET_MODEL_API_BASE_URL}_${provider}`);
  // Logger.log(apiHost);
  const model = getUserProperty(USER_SET_AI_MODEL);
  // Logger.log(model);

  return {
    model,
    provider,
    apiKey,
    apiHost: apiHost || SHEET_CHAT_OPENAI_API_URL,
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
  const userApiKey = getUserProperty(USER_SET_OPENAI_API_KEY);
  if (!userApiKey) {
    const setting = getOpenAISetting();
    apiHost = setting.apiHost;
    apiKey = setting.apiKey;
  } else {
    apiKey = userApiKey;
    apiHost = OPENAI_API_HOST_OFFICIAL;
  }

  var openai = new OpenAIApp(apiKey, apiHost);
  var result = openai.Chat().CreateChatCompletion({
    model: model || 'gpt-4o-mini',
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

  // get api provider, model  from user setting
  const setting = getModelSetting();
  let url;
  let apiKey;
  let tarModel;
  if (!setting.provider) {
    apiKey = getUserProperty(SHEET_CHAT_OPENAI_API_KEY);
    url = 'https://www.sally.bot/api/chat_proxy';
    tarModel = 'gpt-4o-mini';
  } else {
    apiKey = setting.apiKey;
    url = `${setting.apiHost}/chat/completions`;
    tarModel = model || setting.model || 'gpt-4o-mini';
  }

  const response = fetchProxy(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: tarModel,
      messages: messages,
      temperature,
      ...rest,
    }),
  });

  if (!response.ok) {
    return {
      content: response.text(),
      usage: null,
    };
  }

  const result = response.json();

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
  // get api key and api base url by provider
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
    const setting = getOpenAISetting();
    apiKey = setting.apiKey;
    apiHost = setting.apiHost;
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
  const result = chat({ messages, model: 'aa' });
  Logger.log(result);
}
