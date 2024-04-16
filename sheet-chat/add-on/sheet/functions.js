const lock = LockService.getScriptLock();
const interval = 180000; //3 minitues
const requestInterval = 500;
function SALLY_ASK(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  try {
    let cells = flattenArray(args);
    const message = cells.join('\n');
    lock.waitLock(interval);
    Utilities.sleep(requestInterval);
    const result = chat({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content: message,
        },
      ],
      temperature: 0.7,
    });
    return result.content;
  } finally {
    // 释放锁定
    lock.releaseLock();
  }
}
let count = 0;
function SALLY_GPT(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  try {
    let cells = flattenArray(args);
    const message = cells.join('\n');
    lock.waitLock(interval);
    Utilities.sleep(requestInterval);

    const result = chat({
      model: 'gpt-3.5-turbo',
      messages: [
        {
          role: 'system',
          content: message,
        },
      ],
      temperature: 0.7,
    });
    return result.content;
  } finally {
    // 释放锁定
    lock.releaseLock();
  }
}

function SALLY_GEMINI(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  try {
    let cells = flattenArray(args);
    const message = cells.join('\n');
    lock.waitLock(interval);
    Utilities.sleep(requestInterval);

    const result = chat({
      model: 'gemini-pro',
      messages: [
        {
          role: 'system',
          content: message,
        },
      ],
      temperature: 0.7,
    });
    return result.content;
  } finally {
    // 释放锁定
    lock.releaseLock();
  }
}
