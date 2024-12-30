// import docApi from '@api/doc'
import { PromptType, callPrompt } from './writing/util'
/* global global, Office, self, window */
import { insertMarkdown } from '../_share/add-on/mark-katex';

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


interface MarkdownProcessor {
  processChunk: (chunk: string) => Promise<string>;
}

class StreamingMarkdownProcessor {
  processedParagraphsCount: number = 0;
  buffer: string = '';
  paragraphDelimiter: RegExp = /\n\s*\n/;
  async processStream(chunk: string): Promise<{
    newParagraphs: string[];
    remainingBuffer: string;
  }> {
    this.buffer += chunk;
    const parts = this.buffer.split(this.paragraphDelimiter);

    // 保留最后一个可能不完整的段落
    const remainingBuffer = parts.pop() || '';

    // 只处理新的段落
    const newParagraphs = await Promise.all(
      parts.slice(this.processedParagraphsCount)
    );

    // 更新已处理段落计数
    this.processedParagraphsCount = parts.length;

    // 更新buffer只包含未完成的部分
    this.buffer = remainingBuffer;

    return {
      newParagraphs,
      remainingBuffer
    };
  }

  async finalize(): Promise<string[]> {
    if (!this.buffer) return [];
    const final = this.buffer.trim();
    this.buffer = '';
    this.processedParagraphsCount = 0;
    return [final];
  }
}

async function generate(name: PromptType, event: any, position?: Word.InsertLocation) {
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty', 'text']);
      await context.sync();

      if (selection.isEmpty) {
        return "";
      }

      const text = selection.text;
      let range = selection.insertText('Writing...', Word.InsertLocation.after);
      await context.sync();

      // 创建Markdown处理器实例
      const markdownProcessor = new StreamingMarkdownProcessor();

      await callPrompt(name, text, { model: 'gpt-4o-mini', stream: true, temperature: 0.8 },
        async (done, result) => {
          if (done) {
            // 处理最后剩余的内容
            const finalParagraphs = await markdownProcessor.finalize();
            for (const paragraph of finalParagraphs) {
              if (paragraph.trim()) {  // 只插入非空段落
                // range = range.insertOoxml(paragraph, Word.InsertLocation.after);
                await insertMarkdown(paragraph)
              }
            }
            return;
          }

          if (result.delta?.content) {
            // 处理流式内容
            const { newParagraphs, remainingBuffer } =
              await markdownProcessor.processStream(result.delta.content);

            // 只插入新的段落
            for (const paragraph of newParagraphs) {
              if (paragraph.trim()) {  // 只插入非空段落
                // range = range.insertOoxml(paragraph, Word.InsertLocation.after);
                await insertMarkdown(paragraph)
              }
            }
          }
        }
      );
      range.delete();
    });
  } catch (error) {
    await Word.run(async (context) => {
      // 输出异常
      const selection = context.document.getSelection();
      selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
      await context.sync();
    });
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

async function convertToTable(event: any) {
  return await generate('convert_to_table', event)
}

async function convertToFlowchart(event: any) {
  return await generate('convert_to_flowchart', event)
}

async function convertToList(event: any) {
  return await generate('convert_to_list', event)
}

async function convertToEquation(event: any) {
  return await generate('convert_to_equation', event)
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
Office.actions.associate("convertToTable", convertToTable);
Office.actions.associate("convertToFlowchart", convertToFlowchart);
Office.actions.associate("convertToList", convertToList);
Office.actions.associate("convertToEquation", convertToEquation);

// Office.actions.associate("makeTitles", makeTitles);

