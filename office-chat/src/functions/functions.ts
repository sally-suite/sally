/* global clearInterval, console, CustomFunctions, setInterval */

/**
 * Adds two numbers.
 * @customfunction
 * @param first First number
 * @param second Second number
 * @returns The sum of the two numbers.
 */
export function add(first: number, second: number): number {
  debugger;
  return first + second;
}

/**
 * Displays the current time once a second.
 * @customfunction
 * @param invocation Custom function handler
 */
export function clock(invocation: CustomFunctions.StreamingInvocation<string>): void {
  const timer = setInterval(() => {
    const time = currentTime();
    invocation.setResult(time);
  }, 1000);

  invocation.onCanceled = () => {
    clearInterval(timer);
  };
}

/**
 * Returns the current time.
 * @returns String with the current time formatted for the current locale.
 */
export function currentTime(): string {
  return new Date().toLocaleTimeString();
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

/**
 * call current llm modle
 * @customfunction ASK
 * @param message String to write.
 * @returns String to write.
 */
function ask(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  let cells = flattenArray(args);
  const message = cells.join('\n');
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
}

function SALLY_GPT(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  let cells = flattenArray(args);
  const message = cells.join('\n');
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
}

function SALLY_GEMINI(...args) {
  // 遍历args,如果args是一维数组，取值，二维数组，取值，如果是字符串，直接取值，最后拼接成字符串
  let cells = flattenArray(args);
  const message = cells.join('\n');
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
}
