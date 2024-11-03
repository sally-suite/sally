// import docApi from '@api/doc'
import { PromptType, callPrompt } from './writing/util'
/* global global, Office, self, window */

Office.onReady(async () => {

});


async function getSelectedText() {
  const context = await Word.run(async (context) => context)
  var selection = context.document.getSelection();
  selection.load(['isEmpty', 'text'])
  await context.sync()
  if (selection.isEmpty) {
    return "";
  } else {
    return selection.text;
  }
}


async function generate(name: PromptType, event: any, position?: Word.InsertLocation) {
  try {
    await Word.run(async (context) => {
      var selection = context.document.getSelection();
      selection.load(['isEmpty', 'text'])
      await context.sync()

      if (selection.isEmpty) {
        return "";
      }
      const text = selection.text;
      let range = context.document.getSelection();
      await callPrompt(name, text, { stream: true, temperature: 0.8 }, async (done, result) => {
        if (done) {
          return;
        }
        if (result.delta?.content) {
          // var range = context.document.getSelection();
          // 在光标位置插入文本，"Replace" 表示覆盖当前选中内容，"After" 表示插入在后面
          range = range.insertText(result?.delta?.content, Word.InsertLocation.after);
          await context.sync()
        }
      })

    })
    event.completed();
  } catch (error) {
    event.completed();
    console.error(error);
  } finally {
    event.completed();
  }
}

async function makeLonger(event: any) {
  return await generate('make_longer', event)
}

async function makeShorter(event: any) {
  return await generate('make_shorter', event)
}

async function summarize(event: any) {
  return await generate('summarize', event)
}

async function contineWriting(event: any) {
  return await generate('contine_write', event)
}

async function refine(event: any) {
  return await generate('refine', event)
}

async function paraphrase(event: any) {
  return await generate('paraphrase', event)
}

// async function makeTitles(event: any) {
//   return await generate('make_titles', event)
// }

async function help() {
  window.open('https://www.sally.bot/#contact', '_blank')
}
// You must register the function with the following line.
Office.actions.associate("help", help);
Office.actions.associate("summarize", summarize);
Office.actions.associate("makeLonger", makeLonger);
Office.actions.associate("makeShorter", makeShorter);
Office.actions.associate("contineWriting", contineWriting);
Office.actions.associate("refine", refine);
Office.actions.associate("paraphrase", paraphrase);
// Office.actions.associate("makeTitles", makeTitles);

