// const lock = LockService.getScriptLock();
const interval = 180000; //3 minitues
const requestInterval = 500;
/**
 *
 * @param  string model ,gpt-3.5-turbo,gpt-4,gemini-pro
 * @param  {...any} args
 * @returns
 */
function SALLY_ASK(model, ...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  try {
    let cells = flattenArray(args);
    const message = cells.join('\n');
    // lock.waitLock(interval);
    // Utilities.sleep(requestInterval);
    const result = chat({
      model: model || 'gpt-3.5-turbo',
      messages: [
        {
          role: 'user',
          content: message,
        },
      ],
      temperature: 0.7,
    });
    return result.content;
  } finally {
    // 释放锁定
    // lock.releaseLock();
  }
}
let count = 0;
/**
 * Call GPT3.5 in cell
 * @param  {...any} args value or cell address
 * @returns
 */
function SALLY_GPT(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  return SALLY_ASK('gpt-3.5-turbo', ...args);
}

/**
 * Call GPT3.5 in cell
 * @param  {...any} args value or cell address
 * @returns
 */
function SALLY_GPT3(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  return SALLY_ASK('gpt-3.5-turbo', ...args);
}

/**
 * Call GPT4 in cell
 * @param  {...any} args value or cell address
 * @returns
 */
function SALLY_GPT4(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  return SALLY_ASK('gpt-4o', ...args);
}
/**
 * Cal gemini pro model in cell
 * @param  {...any} args value or cell address
 * @returns
 */
function SALLY_GEMINI(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  return SALLY_ASK('gemini-pro', ...args);
}

/**
 * Extract content from the specified cell
 * @param {string} cell The content of the selected cell
 * @param {string} target The target you want to extract
 * @return The extracted content or an error message
 * @customfunction
 */
function SALLY_EXTRACT(cell, target) {
  if (!cell) {
    return 'Please select a cell first';
  }
  if (!target) {
    return 'Please enter a extract target';
  }
  const prompt = `Help me extract target information from text
TEXT:
"""
${cell}
"""

TARGET:
"""
${target}
"""

Only return result, not output other infor.
  `;
  // lock.waitLock(interval);
  // Utilities.sleep(requestInterval);
  const result = chat({
    model: 'gpt-3.5-turbo',
    messages: [
      {
        role: 'user',
        content: prompt,
      },
    ],
    temperature: 0.7,
  });
  return result?.content;
}

/**
 * Translate the content of the selected cell
 * @param {string} cell The content of the selected cell
 * @param {string} target_language  The target you want to translate
 * @return The translated content or an error message
 * @customfunction
 */
function SALLY_TRANS(cell, target) {
  if (!cell) {
    return 'Please select a cell first';
  }
  if (!target) {
    return 'Please enter a target language';
  }
  const prompt = `Help me translate the text to target langauge
TEXT:
"""
${cell}
"""

TARGET LANGUAGE:
"""
${target}
"""

Only return result, not output other infor.
  `;
  // lock.waitLock(interval);
  // Utilities.sleep(requestInterval);
  const result = chat({
    model: 'gpt-3.5-turbo',
    messages: [
      {
        role: 'user',
        content: prompt,
      },
    ],
    temperature: 0.7,
  });
  return result?.content;
}
