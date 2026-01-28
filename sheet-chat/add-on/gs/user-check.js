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
  const userState = getUserState();
  // const { key } = userState;
  // free user need check api limit
  // setUserProperty(SHEET_CHAT_OPENAI_API_KEY, key);
  return userState;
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
