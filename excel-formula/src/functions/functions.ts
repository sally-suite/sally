import { flattenArray, Mutex } from 'chat-list/utils'
import { chat } from 'chat-list/service/message';

// function call interval
const INTERVAL = 1000;
const mutex = new Mutex(INTERVAL);


/**
 * Call llm model
 * @customfunction ASK
 * @param a value or cell address
 * @param b value or cell address
 * @param others value or cell address
 * @returns content from llm model
 * @helpUrl /guide/custom-functions#slask
 */
export async function ask(...args: any[]) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  console.log('ask')
  try {
    await mutex.lock();
    debugger;
    let cells = flattenArray(args[0]);
    console.log('ask', cells)
    const message = cells.join('\n');
    const result = await chat({
      stream: false,
      messages: [
        {
          role: 'user',
          content: message,
        },
      ],
    });
    console.error('ask', result)
    return result?.content;
  } catch (e) {
    console.error('ask', e)
    return e.message;
  } finally {
    mutex.unlock();
  }
}

/**
 * Increments a value once a second.
 * @customfunction
 * @param incrementBy Amount to increment
 * @param invocation Custom function handler
 */
export function increment(incrementBy: number, invocation: CustomFunctions.StreamingInvocation<number>): void {
  let result = 0;
  const timer = setInterval(() => {
    result += incrementBy;
    invocation.setResult(result);
  }, 1000);

  invocation.onCanceled = () => {
    clearInterval(timer);
  };
}

/**
 * Writes a message to console.log().
 * @customfunction LOG
 * @param message String to write.
 * @returns String to write.
 */
export function logMessage(message: string): string {
  console.log(message);

  return message;
}
