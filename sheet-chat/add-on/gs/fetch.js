function fetch(url, options) {
  const email = Session.getActiveUser().getEmail();
  try {
    const { body, headers = {} } = options;
    const response = UrlFetchApp.fetch(url, {
      method: 'POST',
      headers: {
        ...headers,
        Authorization: `Bearer ${SHEET_CHAT_API_KEY}`,
        'Content-Type': 'application/json',
        'user-email': email,
      },
      payload: body,
      muteHttpExceptions: true,
    });
    const content = response.getContentText();
    const result = JSON.parse(content);
    if (result.code === 0) {
      return result.data;
    } else {
      throw new Error(result.message);
    }
  } catch (ex) {
    console.error(ex);
    throw ex;
  }
}

// 实现 fetch 接口规范的代理
function fetchProxy(url, options = {}) {
  // 默认配置
  const defaultOptions = {
    method: 'GET',
    headers: {},
    body: null,
    redirect: 'follow',
    mode: 'cors',
    credentials: 'same-origin',
  };

  // 合并选项
  const finalOptions = { ...defaultOptions, ...options };

  // 转换请求参数为 UrlFetchApp 可用的格式
  const fetchOptions = {
    method: finalOptions.method,
    headers: finalOptions.headers,
    muteHttpExceptions: true,
    followRedirects: finalOptions.redirect === 'follow',
    payload: finalOptions.body,
  };

  // 如果是 POST/PUT/PATCH 请求且 body 是对象，转换为 JSON
  if (
    ['POST', 'PUT', 'PATCH'].includes(finalOptions.method.toUpperCase()) &&
    typeof finalOptions.body === 'object'
  ) {
    fetchOptions.payload = JSON.stringify(finalOptions.body);
    fetchOptions.headers['Content-Type'] = 'application/json';
  }

  try {
    // 发起请求
    const response = UrlFetchApp.fetch(url, fetchOptions);

    // 构造 Response 对象
    return {
      ok: response.getResponseCode() >= 200 && response.getResponseCode() < 300,
      status: response.getResponseCode(),
      statusText: response.getResponseCode().toString(),
      headers: response.getHeaders(),

      // 实现标准 Response 接口的方法
      text: () => Promise.resolve(response.getContentText()),
      json: () => Promise.resolve(JSON.parse(response.getContentText())),
      blob: () => Promise.resolve(response.getBlob()),
      arrayBuffer: () => Promise.resolve(response.getContent()),

      // 原始响应对象
      originalResponse: response,
    };
  } catch (error) {
    throw new Error(`Fetch failed: ${error.message}`);
  }
}
