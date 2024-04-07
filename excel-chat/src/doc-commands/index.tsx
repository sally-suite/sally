import docApi from '@api/doc'
import { callPrompt } from 'chat-list/plugins/sally-doc/util'

/* global global, Office, self, window */

Office.onReady(() => {

});

async function makeLonger(event: any) {
  try {
    await Office.addin.showAsTaskpane();
    const content = await callPrompt('make_longer')
    if (content) {
      await docApi.insertText(content);
    }
  } catch (error) {
    console.error(error);
  }
  event.completed();
}

async function makeShorter(event: any) {
  try {
    const content = await callPrompt('make_shorter')
    if (content) {
      await docApi.insertText(content);
    }
  } catch (error) {
    console.error(error);
  }
  event.completed();
}

async function summrize(event: any) {
  try {
    const content = await callPrompt('summarize')
    if (content) {
      await docApi.insertText(content);
    }
  } catch (error) {
    console.error(error);
  }
  event.completed();
}

async function contineWriting(event: any) {
  try {
    const content = await callPrompt('contine_write')
    if (content) {
      await docApi.insertText(content);
    }
  } catch (error) {
    // Note: In a production add-in, notify the user through your add-in's UI.
    console.error(error);
  }
  event.completed();
}

async function embilish(event: any) {
  try {
    const content = await callPrompt('optimize')
    if (content) {
      await docApi.insertText(content);
    }
  } catch (error) {
    // Note: In a production add-in, notify the user through your add-in's UI.
    console.error(error);
  }
  event.completed();
}

async function makeTitles(event: any) {
  try {
    const content = await callPrompt('make_titles')
    if (content) {
      await docApi.insertText(content);
    }
  } catch (error) {
    // Note: In a production add-in, notify the user through your add-in's UI.
    console.error(error);
  }
  event.completed();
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

