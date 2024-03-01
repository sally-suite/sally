/**
 * Get User info from sheet chat site
 * @returns
 */
function getUserState() {
  const useEmail = Session.getActiveUser().getEmail();
  try {
    const response = UrlFetchApp.fetch(
      `${SHEET_CHAT_BASE_URL}/api/user/check`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SHEET_CHAT_API_KEY}`,
          'Content-Type': 'application/json',
        },
        payload: JSON.stringify({
          email: useEmail,
        }),
        muteHttpExceptions: true,
      }
    );
    const content = response.getContentText();

    const result = JSON.parse(content);
    if (result.code === 0) {
      return result.data;
    }
  } catch (ex) {
    console.error(ex);
    return {
      state: 'paid',
      version: 'standard',
      gpt: 1,
      email: useEmail,
    };
  }

  return {
    state: 'paid',
    version: 'standard',
    gpt: 1,
    email: useEmail,
  };
}

/**
 * Check user state, and update cache,set a cache key 'gpt-allowed' to control api access
 */
function checkUser() {
  const gptAccessKey = GPT_ACCESS_STATE;
  const limitNum = GPT_LIMIT_NUM;
  const userState = getUserState();
  const { state, gpt, exp, version } = userState;

  // free user need check api limit
  if (state === 'free') {
    const gptLimit = getApiLimit();
    const apiKey = getUserProperty(USER_SET_OPENAI_API_KEY);
    setUserProperty(
      gptAccessKey,
      JSON.stringify({
        gpt: gptLimit <= limitNum ? 1 : 0,
        allowed: gptLimit <= limitNum || !!apiKey,
        noApiKey: !apiKey,
        state,
      })
    );
    return {
      ...userState,
      state: 'free',
      gptLimit: Number(gptLimit),
    };
  } else if (state === 'paid') {
    // check api key and api host
    if (gpt == 1) {
      setUserProperty(
        gptAccessKey,
        JSON.stringify({
          gpt,
          allowed: true,
          state,
          version,
        })
      );
      return {
        ...userState,
        noApiKey: false,
      };
    }
  }
}

function updateApiLimit() {
  // free user
  const cacheKey = GPT_API_LIMIT_KEY;
  const num = getUserProperty(cacheKey);
  if (num === null) {
    setUserProperty(cacheKey, 0);
    return true;
  }
  if (Number(num) > GPT_LIMIT_NUM) {
    return false;
  }
  setUserProperty(cacheKey, Number(num) + 1);
}

function getApiLimit() {
  // free user
  const cacheKey = GPT_API_LIMIT_KEY;
  const num = getUserProperty(cacheKey);
  if (num) {
    return Number(num);
  }
  return num || 0;
}

function checkGptAccess() {
  const gptAccessKey = GPT_ACCESS_STATE;
  let cache = getUserProperty(gptAccessKey);
  if (!cache) {
    checkUser();
    cache = getUserProperty(gptAccessKey);
  }
  const { allowed, state, gpt, version } = JSON.parse(cache);
  return { allowed, state, gpt, version };
}

function getPoints() {
  const useEmail = Session.getActiveUser().getEmail();
  try {
    const response = UrlFetchApp.fetch(
      `${SHEET_CHAT_BASE_URL}/api/user/get_points_by_email`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SHEET_CHAT_API_KEY}`,
          'Content-Type': 'application/json',
        },
        payload: JSON.stringify({
          email: useEmail,
        }),
        muteHttpExceptions: true,
      }
    );
    const content = response.getContentText();
    const result = JSON.parse(content);
    if (result.code === 0) {
      return result.data;
    }
  } catch (ex) {
    console.error(ex);
    return 0;
  }
  return 0;
}

function sentMessage(message = {}) {
  const email = Session.getActiveUser().getEmail();
  try {
    const response = UrlFetchApp.fetch(
      `${SHEET_CHAT_BASE_URL}/api/message/sent_message`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SHEET_CHAT_API_KEY}`,
          'Content-Type': 'application/json',
        },
        payload: JSON.stringify({
          email,
          ...message,
        }),
        muteHttpExceptions: true,
      }
    );
    const content = response.getContentText();
    const result = JSON.parse(content);
    if (result.code === 0) {
      return result.data;
    }
  } catch (ex) {
    console.error(ex);
    return 0;
  }
  return 0;
}

function deductPoints(message = {}) {
  const email = Session.getActiveUser().getEmail();
  try {
    const response = UrlFetchApp.fetch(
      `${SHEET_CHAT_BASE_URL}/api/user/deduct_points`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SHEET_CHAT_API_KEY}`,
          'Content-Type': 'application/json',
        },
        payload: JSON.stringify({
          email,
          ...message,
        }),
        muteHttpExceptions: true,
      }
    );
    const content = response.getContentText();
    const result = JSON.parse(content);
    if (result.code === 0) {
      return result.data;
    }
  } catch (ex) {
    console.error(ex);
    return 0;
  }
  return 0;
}

function deductPoints(message = {}) {
  const email = Session.getActiveUser().getEmail();
  try {
    const response = UrlFetchApp.fetch(
      `${SHEET_CHAT_BASE_URL}/api/user/deduct_points`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SHEET_CHAT_API_KEY}`,
          'Content-Type': 'application/json',
        },
        payload: JSON.stringify({
          email,
          ...message,
        }),
        muteHttpExceptions: true,
      }
    );
    const content = response.getContentText();
    const result = JSON.parse(content);
    if (result.code === 0) {
      return result.data;
    }
  } catch (ex) {
    console.error(ex);
    return 0;
  }
  return 0;
}
