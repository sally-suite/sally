import { flattenArray, Mutex, template } from 'chat-list/utils'
import { chat } from 'chat-list/service/message';
import prompts from './prompt';
// function call interval
const INTERVAL = 1000;
const mutex = new Mutex(INTERVAL);


/**
 * Join values into a single string, and send it to LLM.
 * @customfunction
 * @param {string} value1 First value (required)
 * @param {string} [value2] Second value (optional)
 * @param {string} [value3] Third value (optional)
 * @param {string} [value4] Fourth value (optional)
 * @param {string} [value5] Fifth value (optional)
 * @param {string} [value6] Sixth value (optional)
 * @param {string} [value7] Seventh value (optional)
 * @param {string} [value8] Eighth value (optional)
 * @param {string} [value9] Ninth value (optional)
 * @param {string} [value10] Tenth value (optional)
 */
export async function ask(value1, value2, value3, value4, value5, value6, value7, value8, value9, value10,): Promise<string> {
  const values = [value1, value2, value3, value4, value5, value6, value7, value8, value9, value10];
  console.log(value1, value2, value3, value4, value5, value6, value7, value8, value9, value10)
  try {
    // await mutex.lock();
    let cells = flattenArray(values.filter((arg) => arg !== undefined && arg !== null));
    console.log('ask', cells)
    const message = cells.join('\n');
    const result = await chat({
      stream: true,
      messages: [
        {
          role: 'user',
          content: message,
        },
      ],
    }, (done, result) => {
      // invocation.setResult(result.content)
    });
    return result?.content;
  } catch (e) {
    console.error('ask', e)
    return e.message;
  } finally {
    // mutex.unlock();
  }
}

/**
 *  Extract the target value from the value.
 * @customfunction
 * @param value {any} value
 * @param target {any} the target value to extract
 */
export async function extract(value, target,): Promise<string> {
  const tpl = prompts['extract']
  const content = template(tpl, {
    input: value,
    target,
  })
  return ask(content, null, null, null, null, null, null, null, null, null);
}
/**
 * Translate the value to the target language.
 * @customfunction
 * @param value {any} value
 * @param language {any} target language
 */
export async function trans(value, language): Promise<string> {
  const tpl = prompts['translate']
  const content = template(tpl, {
    input: value,
    language,
  })
  return ask(content, null, null, null, null, null, null, null, null, null);
}

