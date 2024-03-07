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
  const userState = getUserState();
  const { state, version } = userState;
  // free user need check api limit
  if (state === 'free') {
    setUserProperty(
      gptAccessKey,
      JSON.stringify({
        state,
        version: 'basic',
      })
    );
    return {
      ...userState,
      state: 'free',
    };
  } else if (state === 'paid') {
    // check api key and api host
    setUserProperty(
      gptAccessKey,
      JSON.stringify({
        state,
        version,
      })
    );
    return {
      ...userState,
    };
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
  const { state, version } = JSON.parse(cache);
  return { state, version };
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
