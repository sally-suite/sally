function base64ToFile(base64Data, mimeType, fileName) {
  // 将Base64数据解码为字节数组
  var bytes = Utilities.base64Decode(base64Data);

  var blob = Utilities.newBlob(bytes, mimeType);
  blob.setName(fileName);

  return blob;
}

function getMimeType(base64Url) {
  if (base64Url.startsWith('http')) {
    return 'image/png';
  }
  const matches = base64Url.match(
    /^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-+.]+);base64,/
  );
  if (matches && matches.length > 1) {
    return matches[1];
  }
  return null;
}

function getEmail() {
  const email = Session.getActiveUser().getEmail();
  return email;
}

/**
 * Set user property by key
 * @param {string} key
 * @param {object} info
 */
function setUserProperty(key, info) {
  var userProperties = PropertiesService.getUserProperties();
  userProperties.setProperty(key, info);
}
/**
 * Get user property by key
 * @param {string} key
 * @returns
 */
function getUserProperty(key) {
  var userProperties = PropertiesService.getUserProperties();
  const config = userProperties.getProperty(key);
  return config;
}

/**
 * Set user cache by key
 * @param {string} key
 * @param {object} info
 */
function saveUserCache(key, info = '') {
  const cache = CacheService.getUserCache();
  cache.put(key, JSON.stringify(info));
}
/**
 * Get user cache by key
 * @param {string} key
 * @returns
 */
function getUserCache(key) {
  const cache = CacheService.getUserCache();
  const value = cache.get(key);
  if (value) {
    return JSON.parse(value);
  }
  return value;
}

function _template(template, data) {
  return template.replace(/\{\{(.*?)\}\}/g, (_, key) => data[key.trim()] || '');
}

function _extractJsonDataFromMd(inputText) {
  try {
    const result = JSON.parse(inputText);
    return result;
  } catch (err) {
    // Regular expression to extract JSON data
    const regex = /```.*\n([\s\S]+?)```/;
    const match = regex.exec(inputText);

    if (match && match[1]) {
      const jsonData = match[1];
      try {
        const jsonObject = JSON.parse(jsonData);
        return jsonObject;
      } catch (error) {
        console.error('Error parsing JSON:', error);
      }
    }
  }
  return;
}
