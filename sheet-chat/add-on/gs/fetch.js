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
