import docApi from '@api/doc'
import { PromptType, callPrompt } from 'chat-list/plugins/sally-slide/util'
/* global global, Office, self, window */

Office.onReady(async () => {

});


async function generate(name: PromptType, event: any, position?: Word.InsertLocation) {
  try {
    await docApi.insertText('\n', { type: 'html' });
    await callPrompt(name, { stream: true, temperature: 0.8 }, async (done, result) => {
      if (done) {
        return;
      }
      if (result.delta?.content) {
        await docApi.insertText(result.delta?.content, { type: 'html' });
      }
    })
  } catch (error) {
    console.error(error);
  }
  event.completed();
}

async function makeLonger(event: any) {
  return await generate('make_longer', event)
}

async function makeShorter(event: any) {
  return await generate('make_shorter', event)
}

async function summrize(event: any) {
  return await generate('summarize', event)
}

async function contineWriting(event: any) {
  return await generate('contine_write', event)
}

async function embilish(event: any) {
  return await generate('optimize', event)
}

async function makeTitles(event: any) {
  return await generate('make_titles', event)
}

async function help() {
  window.open('https://www.sheet-chat.site/#contact', '_blank')
}
// You must register the function with the following line.
Office.actions.associate("help", help);
Office.actions.associate("summrize", summrize);
Office.actions.associate("makeLonger", makeLonger);
Office.actions.associate("makeShorter", makeShorter);
Office.actions.associate("contineWriting", contineWriting);
Office.actions.associate("embilish", embilish);
Office.actions.associate("makeTitles", makeTitles);

