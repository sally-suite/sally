/// <reference types="office-js" />

// import docApi from '@api/doc'
import { PromptType, callPrompt } from './writing/util'
/* global global, Office, self, window */
// import { insertMarkdown, insertFootnoteToDoc } from '../_share/add-on/mark-katex';
import { insertMarkdown as insertMarkdownToDoc, insertFootnoteToDoc } from '../_share/add-on/mark-katex';

import { extractJsonDataFromMd, sleep, StreamingMarkdownProcessor } from 'chat-list/utils';
import api from '@api/index';
import { getCurrentModelConfig } from 'chat-list/local/local';
import { DEFAULT_MODEL } from 'chat-list/config/llm';

import docApi from '@api/doc';

// Storage keys for localStorage
const STORAGE_KEYS = {
  IS_EXECUTING: 'office_addon_is_executing',
  LAST_EXECUTION_TIME: 'office_addon_last_execution_time',
  CURRENT_OPERATION: 'office_addon_current_operation'
};

// Global state management - prevent duplicate execution using localStorage
const executionState = {
  debounceDelay: 3000, // Debounce delay time (milliseconds)

  // Check if any operation is executing
  isExecuting(): boolean {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.IS_EXECUTING);
      return stored === 'true';
    } catch (e) {
      console.warn('Failed to read execution state from localStorage:', e);
      return false;
    }
  },

  // Set execution state
  setExecuting(executing: boolean, operationName?: string): void {
    try {
      localStorage.setItem(STORAGE_KEYS.IS_EXECUTING, executing.toString());
      if (executing && operationName) {
        localStorage.setItem(STORAGE_KEYS.CURRENT_OPERATION, operationName);
      } else if (!executing) {
        localStorage.removeItem(STORAGE_KEYS.CURRENT_OPERATION);
      }
    } catch (e) {
      console.warn('Failed to save execution state to localStorage:', e);
    }
  },

  // Get current executing operation name
  getCurrentOperation(): string {
    try {
      return localStorage.getItem(STORAGE_KEYS.CURRENT_OPERATION) || 'unknown';
    } catch (e) {
      console.warn('Failed to read current operation from localStorage:', e);
      return 'unknown';
    }
  },

  // Get last execution time
  getLastExecutionTime(): number {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.LAST_EXECUTION_TIME);
      return stored ? parseInt(stored, 10) : 0;
    } catch (e) {
      console.warn('Failed to read execution time from localStorage:', e);
      return 0;
    }
  },

  // Set last execution time
  setLastExecutionTime(time: number): void {
    try {
      localStorage.setItem(STORAGE_KEYS.LAST_EXECUTION_TIME, time.toString());
    } catch (e) {
      console.warn('Failed to save execution time to localStorage:', e);
    }
  },

  // Clean up stale execution state (if operation has been "executing" for more than 5 minutes)
  cleanupStaleExecution(): void {
    try {
      if (this.isExecuting()) {
        const now = Date.now();
        const lastTime = this.getLastExecutionTime();

        // If operation has been "executing" for more than 5 minutes, consider it stale
        if (now - lastTime > 5 * 60 * 1000) {
          const currentOp = this.getCurrentOperation();
          this.setExecuting(false);
          console.log(`Cleaned up stale execution state for operation: ${currentOp}`);
        }
      }
    } catch (e) {
      console.warn('Failed to cleanup stale execution:', e);
    }
  }
};


// Debounce decorator function
function debounce(func: Function, actionName: string) {
  return async function (event: any, ...args: any[]) {
    const now = Date.now();
    const lastTime = executionState.getLastExecutionTime();

    // If too soon since last execution, ignore this execution
    if (now - lastTime < executionState.debounceDelay) {
      console.log(`Operation ${actionName} blocked by debounce (last execution: ${now - lastTime}ms ago)`);
      event.completed();
      return;
    }

    // If any operation is currently executing, ignore this execution
    if (executionState.isExecuting()) {
      const currentOp = executionState.getCurrentOperation();
      console.log(`Operation ${actionName} blocked - ${currentOp} is currently executing`);
      event.completed();
      return;
    }

    // Mark as starting execution
    executionState.setExecuting(true, actionName);
    executionState.setLastExecutionTime(now);

    try {
      // Execute original function
      await func.call(this, event, ...args);
    } finally {
      // Ensure state is cleaned up after execution
      executionState.setExecuting(false);
    }
  };
}

// Optional: Add a function to manually clear execution state (for debugging)
function clearExecutionState() {
  try {
    localStorage.removeItem(STORAGE_KEYS.IS_EXECUTING);
    localStorage.removeItem(STORAGE_KEYS.LAST_EXECUTION_TIME);
    localStorage.removeItem(STORAGE_KEYS.CURRENT_OPERATION);
    console.log('Execution state cleared');
  } catch (e) {
    console.warn('Failed to clear execution state:', e);
  }
}

// User feedback function - show operation status
async function showExecutionStatus(message: string) {
  await Word.run(async (context) => {
    const selection = context.document.getSelection();
    const range = selection.insertText(`${message}\n`, Word.InsertLocation.after);
    await context.sync();
    await sleep(2000);
    range.delete();
    await context.sync();
  });
}

Office.onReady(async () => {
  clearExecutionState();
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

async function generate(name: PromptType, event: any, position: string = Word.InsertLocation.after) {
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty']);
      await context.sync();

      if (selection.isEmpty) {
        await showExecutionStatus("Please select text to process first");
        return "";
      }

      const text = await docApi.getSelectedText();
      let range = selection.insertText('Writing...', Word.InsertLocation.after);
      range.insertText('\n', Word.InsertLocation.before);
      await context.sync();

      // Create Markdown processor instance
      const markdownProcessor = new StreamingMarkdownProcessor();
      const { apiKey } = await getCurrentModelConfig();
      await callPrompt(name, text, {
        model: apiKey ? undefined : DEFAULT_MODEL,
        stream: true,
        temperature: 0.8
      },
        async (done, result) => {
          if (done) {
            // Process remaining content
            const finalParagraphs = await markdownProcessor.finalize();
            for (const paragraph of finalParagraphs) {
              if (paragraph.trim()) {  // Only insert non-empty paragraphs
                // console.log(paragraph)
                await insertMarkdownToDoc(paragraph)
              }
            }
            return;
          }

          if (result.delta?.content) {
            // Process streaming content
            const { newParagraphs, remainingBuffer } =
              await markdownProcessor.processStream(result.delta.content);

            // Only insert new paragraphs
            for (const paragraph of newParagraphs) {
              if (paragraph.trim()) {  // Only insert non-empty paragraphs
                // console.log(paragraph)
                await insertMarkdownToDoc(paragraph)
              }
            }
          }
        }
      );
      range.delete();
      if (position === Word.InsertLocation.replace) {
        selection.delete();
      }
    });

  } catch (error: any) {
    await Word.run(async (context) => {
      // Output error
      const selection = context.document.getSelection();
      selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
      await context.sync();
    });
    console.error(error);
  } finally {
    event.completed();
  }
}

// Wrap all functions that need debounce protection
async function makeLonger(event: any) {
  return await generate('make_longer', event, 'Replace')
}

async function makeShorter(event: any) {
  return await generate('make_shorter', event, 'Replace')
}

async function summarize(event: any) {
  return await generate('summarize', event)
}

async function contineWriting(event: any) {
  return await generate('contine_write', event)
}

async function refine(event: any) {
  return await generate('refine', event, 'Replace')
}

async function spellCheck(event: any) {
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty']);
      await context.sync();

      if (selection.isEmpty) {
        await showExecutionStatus("Please select text to check first");
        return "";
      }

      // 获取选中文本所在的段落
      const paragraphs = selection.paragraphs;
      paragraphs.load(['items', 'text']);
      await context.sync();

      if (paragraphs.items.length === 0) {
        await showExecutionStatus("No paragraphs found in selection");
        return "";
      }

      const messageRange = selection.insertText('Checking spelling...\n', Word.InsertLocation.after);
      await context.sync();

      const { apiKey } = await getCurrentModelConfig();

      // 按字符数合并段落处理
      const batches = createParagraphBatches(paragraphs.items);

      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];

        try {
          // 合并批次中所有段落的文本
          const batchText = batch.paragraphs.map(p => p.text.trim()).join('\n\n');

          if (!batchText) {
            continue; // 跳过空批次
          }
          console.log(batchText)
          const result = await callPrompt('spell_check', batchText, {
            model: apiKey ? undefined : DEFAULT_MODEL,
            stream: true,
            temperature: 0.8
          }, () => { });

          if (result) {
            const comment = extractJsonDataFromMd(result);
            const { comments = [] } = comment;

            // 在批次中的每个段落中搜索和替换
            for (let j = 0; j < comments.length; j++) {
              const { original, suggestion, corrected, type } = comments[j];

              // 在批次的所有段落中搜索
              for (let k = 0; k < batch.paragraphs.length; k++) {
                const paragraph = batch.paragraphs[k];

                const ranges = paragraph.search(original, {
                  matchCase: false,
                  matchWholeWord: false,
                  matchWildcards: false
                });

                ranges.load('items');
                await context.sync();

                if (ranges.items.length === 0) {
                  continue; // 在这个段落中没找到，继续下一个段落
                }

                // 从后往前替换，避免位置偏移问题
                for (let l = ranges.items.length - 1; l >= 0; l--) {
                  const range = ranges.items[l];
                  try {
                    // 替换文本
                    range.insertText(corrected, Word.InsertLocation.replace);

                    // 添加批注
                    range.insertComment(`${original} → ${corrected}`);

                    await context.sync();
                  } catch (replaceError) {
                    console.error(`Error replacing text in batch ${batchIndex + 1}, paragraph ${k + 1}:`, replaceError);
                  }
                }
              }
            }
          }
        } catch (batchError) {
          console.error(`Error processing batch ${batchIndex + 1}:`, batchError);
          // 继续处理下一个批次
        }
      }

      // 删除状态消息
      messageRange.delete();
      await context.sync();

      await showExecutionStatus("Spell check completed!");
    });

    event.completed();
  } catch (error) {
    try {
      await Word.run(async (context) => {
        const selection = context.document.getSelection();
        selection.insertText(`Sorry, there was an error during spell check.\n${error.toString()}`, Word.InsertLocation.after);
        await context.sync();
      });
    } catch (insertError) {
      console.error('Error inserting error message:', insertError);
    }

    console.error('Spell check error:', error);
    event.completed();
  } finally {
    event.completed();
  }
}

// 辅助函数：按字符数创建段落批次
function createParagraphBatches(paragraphs: Word.Paragraph[]): Array<{ paragraphs: Word.Paragraph[], totalChars: number }> {
  const MIN_BATCH_CHARS = 1000; // 最小批次字符数
  const MAX_BATCH_CHARS = 2000; // 最大批次字符数

  const batches: any[] = [];
  let currentBatch: any[] = [];
  let currentChars = 0;

  for (let i = 0; i < paragraphs.length; i++) {
    const paragraph = paragraphs[i];
    const paragraphText = paragraph.text.trim();

    // 跳过空段落
    if (!paragraphText) {
      continue;
    }

    const paragraphChars = paragraphText.length;

    // 如果单个段落就超过最大限制，单独成批
    if (paragraphChars > MAX_BATCH_CHARS) {
      // 先处理当前批次（如果有内容）
      if (currentBatch.length > 0) {
        batches.push({
          paragraphs: [...currentBatch],
          totalChars: currentChars
        });
        currentBatch = [];
        currentChars = 0;
      }

      // 超长段落单独成批
      batches.push({
        paragraphs: [paragraph],
        totalChars: paragraphChars
      });
      continue;
    }

    // 检查加入当前段落后是否超过最大限制
    if (currentChars + paragraphChars > MAX_BATCH_CHARS && currentBatch.length > 0) {
      // 当前批次已满，先提交
      batches.push({
        paragraphs: [...currentBatch],
        totalChars: currentChars
      });
      currentBatch = [];
      currentChars = 0;
    }

    // 将段落加入当前批次
    currentBatch.push(paragraph);
    currentChars += paragraphChars;

    // 如果达到最小阈值且这是最后一个段落，或者已经达到合适的大小
    if (currentChars >= MIN_BATCH_CHARS && (i === paragraphs.length - 1 || currentChars >= MAX_BATCH_CHARS * 0.8)) {
      batches.push({
        paragraphs: [...currentBatch],
        totalChars: currentChars
      });
      currentBatch = [];
      currentChars = 0;
    }
  }

  // 处理剩余的段落
  if (currentBatch.length > 0) {
    batches.push({
      paragraphs: [...currentBatch],
      totalChars: currentChars
    });
  }

  return batches;
}

async function spellCheck2(event: any) {
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty']);
      await context.sync();

      if (selection.isEmpty) {
        await showExecutionStatus("Please select text to check first");
        return "";
      }

      // 获取选中文本所在的段落
      const paragraphs = selection.paragraphs;
      paragraphs.load(['items', 'text']);
      await context.sync();

      if (paragraphs.items.length === 0) {
        await showExecutionStatus("No paragraphs found in selection");
        return "";
      }

      const messageRange = selection.insertText('Checking spelling...\n', Word.InsertLocation.after);
      await context.sync();

      const { apiKey } = await getCurrentModelConfig();

      // 按段落处理
      for (let i = 0; i < paragraphs.items.length; i++) {
        const paragraph = paragraphs.items[i];
        const paragraphText = paragraph.text.trim();

        if (!paragraphText) {
          continue; // 跳过空段落
        }
        console.log(paragraphText)
        try {
          const result = await callPrompt('spell_check', paragraphText, {
            model: apiKey ? undefined : DEFAULT_MODEL,
            stream: true,
            temperature: 0.8
          }, () => { });

          if (result) {
            const comment = extractJsonDataFromMd(result);
            const { comments = [] } = comment;

            // 在当前段落范围内进行搜索和替换
            for (let j = 0; j < comments.length; j++) {
              const { original, suggestion, corrected, type } = comments[j];

              // 重要：在段落范围内搜索，而不是在整个选区内搜索
              const ranges = paragraph.search(original, {
                matchCase: false,
                matchWholeWord: false,
                matchWildcards: false
              });

              ranges.load('items');
              await context.sync();

              if (ranges.items.length === 0) {
                console.log(`Text "${original}" not found in paragraph ${i + 1}`);
                continue;
              }

              // 从后往前替换，避免位置偏移问题
              for (let k = ranges.items.length - 1; k >= 0; k--) {
                const range = ranges.items[k];
                try {
                  // 替换文本
                  range.insertText(corrected, Word.InsertLocation.replace);

                  // 添加批注
                  range.insertComment(`${original} → ${corrected}`);

                  await context.sync();
                } catch (replaceError) {
                  console.error(`Error replacing text in paragraph ${i + 1}:`, replaceError);
                }
              }
            }
          }
        } catch (paragraphError) {
          console.error(`Error processing paragraph ${i + 1}:`, paragraphError);
          // 继续处理下一个段落
        }
      }

      // 删除状态消息
      messageRange.delete();
      await context.sync();

      await showExecutionStatus("Spell check completed!");
    });

    event.completed();
  } catch (error) {
    try {
      await Word.run(async (context) => {
        const selection = context.document.getSelection();
        selection.insertText(`Sorry, there was an error during spell check.\n${error.toString()}`, Word.InsertLocation.after);
        await context.sync();
      });
    } catch (insertError) {
      console.error('Error inserting error message:', insertError);
    }

    console.error('Spell check error:', error);
    event.completed();
  }
}

// 语法检查函数 - 基础版本（使用批处理）
async function grammarCheck(event: any) {
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty']);
      await context.sync();

      if (selection.isEmpty) {
        await showExecutionStatus("Please select text to check first");
        return "";
      }

      // 获取选中文本所在的段落
      const paragraphs = selection.paragraphs;
      paragraphs.load(['items', 'text']);
      await context.sync();

      if (paragraphs.items.length === 0) {
        await showExecutionStatus("No paragraphs found in selection");
        return "";
      }

      const messageRange = selection.insertText('Checking grammar...\n', Word.InsertLocation.after);
      await context.sync();

      const { apiKey } = await getCurrentModelConfig();

      // 按字符数合并段落处理
      const batches = createParagraphBatches(paragraphs.items);

      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];

        try {
          // 合并批次中所有段落的文本
          const batchText = batch.paragraphs.map(p => p.text.trim()).join('\n\n');

          if (!batchText) {
            continue; // 跳过空批次
          }
          console.log(batchText)
          const result = await callPrompt('spell_grammar', batchText, {
            model: apiKey ? undefined : DEFAULT_MODEL,
            stream: true,
            temperature: 0.8,
          }, () => { });

          if (result) {
            const comment = extractJsonDataFromMd(result);
            const { comments = [] } = comment;

            // 在批次中的每个段落中搜索和替换
            for (let j = 0; j < comments.length; j++) {
              const { original, suggestion, corrected, type } = comments[j];

              // 在批次的所有段落中搜索
              for (let k = 0; k < batch.paragraphs.length; k++) {
                const paragraph = batch.paragraphs[k];

                const ranges = paragraph.search(original, {
                  matchCase: false,
                  matchWholeWord: false,
                  matchWildcards: false
                });

                ranges.load('items');
                await context.sync();

                if (ranges.items.length === 0) {
                  continue; // 在这个段落中没找到，继续下一个段落
                }

                // 从后往前替换，避免位置偏移问题
                for (let l = ranges.items.length - 1; l >= 0; l--) {
                  const range = ranges.items[l];
                  try {
                    // 替换文本
                    range.insertText(corrected, Word.InsertLocation.replace);

                    // 添加批注
                    range.insertComment(suggestion);

                    await context.sync();
                  } catch (replaceError) {
                    console.error(`Error replacing text in batch ${batchIndex + 1}, paragraph ${k + 1}:`, replaceError);
                  }
                }
              }

              // 添加延时，避免操作过快
              await sleep(500);
            }
          }
        } catch (batchError) {
          console.error(`Error processing batch ${batchIndex + 1}:`, batchError);
          // 继续处理下一个批次
        }
      }

      // 删除状态消息
      messageRange.delete();
      await context.sync();

      await showExecutionStatus("Grammar check completed!");
    });

    event.completed();
  } catch (error) {
    try {
      await Word.run(async (context) => {
        const selection = context.document.getSelection();
        selection.insertText(`Sorry, there was an error during grammar check.\n${error.toString()}`, Word.InsertLocation.after);
        await context.sync();
      });
    } catch (insertError) {
      console.error('Error inserting error message:', insertError);
    }

    console.error('Grammar check error:', error);
    event.completed();
  } finally {
    event.completed();
  }
}

async function grammarCheck2(event: any) {
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty']);
      await context.sync();

      if (selection.isEmpty) {
        await showExecutionStatus("Please select text to check first");
        return "";
      }

      // 获取选中文本所在的段落
      const paragraphs = selection.paragraphs;
      paragraphs.load(['items', 'text']);
      await context.sync();

      if (paragraphs.items.length === 0) {
        await showExecutionStatus("No paragraphs found in selection");
        return "";
      }

      const messageRange = selection.insertText('Checking grammar...\n', Word.InsertLocation.after);
      await context.sync();

      const { apiKey } = await getCurrentModelConfig();

      // 按段落处理
      for (let i = 0; i < paragraphs.items.length; i++) {
        const paragraph = paragraphs.items[i];
        const paragraphText = paragraph.text.trim();

        if (!paragraphText) {
          continue; // 跳过空段落
        }

        try {
          const result = await callPrompt('spell_grammar', paragraphText, {
            model: apiKey ? undefined : DEFAULT_MODEL,
            stream: true,
            temperature: 0.8
          }, () => { });

          if (result) {
            const comment = extractJsonDataFromMd(result);
            const { comments = [] } = comment;

            // 在当前段落范围内进行搜索和替换
            for (let j = 0; j < comments.length; j++) {
              const { original, suggestion, corrected, type } = comments[j];

              // 重要：在段落范围内搜索，而不是在整个选区内搜索
              const ranges = paragraph.search(original, {
                matchCase: false,
                matchWholeWord: false,
                matchWildcards: false
              });

              ranges.load('items');
              await context.sync();

              if (ranges.items.length === 0) {
                console.log(`Text "${original}" not found in paragraph ${i + 1}`);
                continue;
              }

              // 从后往前替换，避免位置偏移问题
              for (let k = ranges.items.length - 1; k >= 0; k--) {
                const range = ranges.items[k];
                try {
                  // 替换文本
                  range.insertText(corrected, Word.InsertLocation.replace);

                  // 添加批注
                  range.insertComment(suggestion);

                  await context.sync();
                } catch (replaceError) {
                  console.error(`Error replacing text in paragraph ${i + 1}:`, replaceError);
                }
              }
            }
          }
        } catch (paragraphError) {
          console.error(`Error processing paragraph ${i + 1}:`, paragraphError);
          // 继续处理下一个段落
        }
      }

      // 删除状态消息
      messageRange.delete();
      await context.sync();

      await showExecutionStatus("Grammar check completed!");
    });

    event.completed();
  } catch (error) {
    try {
      await Word.run(async (context) => {
        const selection = context.document.getSelection();
        selection.insertText(`Sorry, there was an error during grammar check.\n${error.toString()}`, Word.InsertLocation.after);
        await context.sync();
      });
    } catch (insertError) {
      console.error('Error inserting error message:', insertError);
    }

    console.error('Grammar check error:', error);
    event.completed();
  }
}

async function addCitation(event: any) {
  const name = 'add_citation';
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty', 'text']);
      await context.sync();

      if (selection.isEmpty) {
        await showExecutionStatus("Please select text to add citation to first");
        return "";
      }

      const text = await docApi.getSelectedText();
      let range = selection.insertText('Searching...\n', Word.InsertLocation.after);
      await context.sync();

      const { apiKey } = await getCurrentModelConfig();
      const result = await callPrompt(name, text, {
        model: apiKey ? undefined : DEFAULT_MODEL,
        stream: false,
        temperature: 0.8
      });

      if (result) {
        const footNote = extractJsonDataFromMd(result);
        const title = footNote.title;
        const papers = await api.searchScholar({
          keyword: title,
        })
        if (papers.length > 0) {
          const paper = papers[0];
          const url = paper.link || paper.pdfUrl;
          footNote.url = url;
        }
        await insertFootnoteToDoc(footNote, selection);
      }
      range.delete();
      return context.sync();
    });

  } catch (error) {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
      await context.sync();
    });
    console.error(error);
  } finally {
    event.completed();
  }
}

async function reviewComment(event: any) {
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty', 'text']);
      await context.sync();

      if (selection.isEmpty) {
        await showExecutionStatus("Please select text to review first");
        return "";
      }

      const text = await docApi.getSelectedText();
      const messageRange = selection.insertText('Reviewing...\n', Word.InsertLocation.after);

      await context.sync();
      const { apiKey } = await getCurrentModelConfig();
      const result = await callPrompt('review_comment', text, {
        model: apiKey ? undefined : DEFAULT_MODEL,
        stream: false,
        temperature: 0.8
      });

      if (result) {
        const comment = extractJsonDataFromMd(result);
        const { comments = [] } = comment;

        for (let i = 0; i < comments.length; i++) {
          const { original, suggestion, type } = comments[i];
          const ranges = selection.search(original);
          ranges.load('items');
          await context.sync();
          for (let range of ranges.items) {
            range.insertComment(suggestion);
          }
          await context.sync();
          await sleep(1000);
        }
      }
      messageRange.delete();
    });

  } catch (error) {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
      await context.sync();
    });
    console.error(error);
  } finally {
    event.completed();
  }
}

async function correctComment(event: any) {
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty', 'text']);
      await context.sync();

      if (selection.isEmpty) {
        await showExecutionStatus("Please select text to correct first");
        return "";
      }

      const text = await docApi.getSelectedText();
      const messageRange = selection.insertText('Correcting...\n', Word.InsertLocation.after);

      await context.sync();
      const { apiKey } = await getCurrentModelConfig();
      const result = await callPrompt('correct_comment', text, {
        model: apiKey ? undefined : DEFAULT_MODEL,
        stream: false,
        temperature: 0.8
      });

      if (result) {
        const comment = extractJsonDataFromMd(result);
        const { comments = [] } = comment;

        for (let i = 0; i < comments.length; i++) {
          const { original, suggestion, corrected, type } = comments[i];
          const ranges = selection.search(original);
          ranges.load('items');
          await context.sync();
          for (let range of ranges.items) {
            range.insertText(corrected, Word.InsertLocation.replace);
            range.insertComment(suggestion);
          }
          await context.sync();
          await sleep(1000);
        }
      }
      messageRange.delete();
    });

  } catch (error) {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
      await context.sync();
    });
    console.error(error);
  } finally {
    event.completed();
  }
}

async function detecAIComment(event: any) {
  try {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.load(['isEmpty', 'text']);
      await context.sync();

      if (selection.isEmpty) {
        await showExecutionStatus("Please select text to detect first");
        return "";
      }

      const text = await docApi.getSelectedText();
      const messageRange = selection.insertText('Detecting...\n', Word.InsertLocation.after);

      await context.sync();
      const { apiKey } = await getCurrentModelConfig();
      const result = await callPrompt('detect', text, {
        model: apiKey ? undefined : DEFAULT_MODEL,
        stream: false,
        temperature: 0.8
      });

      if (result) {
        const comment = extractJsonDataFromMd(result);
        const { comments = [] } = comment;

        for (let i = 0; i < comments.length; i++) {
          const { sentences, explanation } = comments[i];
          const ranges = selection.search(sentences);
          ranges.load('items');

          await context.sync();
          if (!ranges.items.length) {
            continue;
          }
          for (let range of ranges.items) {
            range.insertComment(explanation);
          }
          await context.sync();
          await sleep(1000);
        }
      }
      messageRange.delete();
    });

  } catch (error) {
    await Word.run(async (context) => {
      const selection = context.document.getSelection();
      selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
      await context.sync();
    });
    console.error(error);
  } finally {
    event.completed();
  }
}

async function paraphrase(event: any) {
  return await generate('rephrase', event, 'Replace')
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

async function removeAllComments(event: any) {
  await Word.run(async (context) => {
    const comments = context.document.body.getComments();
    comments.load('items');
    await context.sync();

    for (let i = comments.items.length - 1; i >= 0; i--) {
      comments.items[i].delete();
    }

    await context.sync();
    event.completed();
  });
}

async function help() {
  window.open('https://www.sally.bot/#contact', '_blank')
}

// Apply debounce decorator to all needed functions
const debouncedFunctions = {
  help: debounce(help, 'help'),
  summarize: debounce(summarize, 'summarize'),
  makeLonger: debounce(makeLonger, 'makeLonger'),
  makeShorter: debounce(makeShorter, 'makeShorter'),
  contineWriting: debounce(contineWriting, 'contineWriting'),
  refine: debounce(refine, 'refine'),
  spellCheck: debounce(spellCheck, 'spellCheck'),
  grammarCheck: debounce(grammarCheck, 'grammarCheck'),
  addCitation: debounce(addCitation, 'addCitation'),
  reviewComment: debounce(reviewComment, 'review'),
  correctComment: debounce(correctComment, 'correct'),
  detecAIComment: debounce(detecAIComment, 'detect'),
  paraphrase: debounce(paraphrase, 'paraphrase'),
  removeAllComments: debounce(removeAllComments, 'removeAllComments'),
  convertToTable: debounce(convertToTable, 'convertToTable'),
  convertToFlowchart: debounce(convertToFlowchart, 'convertToFlowchart'),
  convertToList: debounce(convertToList, 'convertToList'),
  convertToEquation: debounce(convertToEquation, 'convertToEquation')
};

// Register debounced functions
Office.actions.associate("help", debouncedFunctions.help);
Office.actions.associate("summarize", debouncedFunctions.summarize);
Office.actions.associate("makeLonger", debouncedFunctions.makeLonger);
Office.actions.associate("makeShorter", debouncedFunctions.makeShorter);
Office.actions.associate("contineWriting", debouncedFunctions.contineWriting);
Office.actions.associate("refine", debouncedFunctions.refine);
Office.actions.associate("spellCheck", debouncedFunctions.spellCheck);
Office.actions.associate("grammarCheck", debouncedFunctions.grammarCheck);
Office.actions.associate("addCitation", debouncedFunctions.addCitation);
Office.actions.associate("review", debouncedFunctions.reviewComment);
Office.actions.associate("correct", debouncedFunctions.correctComment);
Office.actions.associate("detect", debouncedFunctions.detecAIComment);
Office.actions.associate("paraphrase", debouncedFunctions.paraphrase);
Office.actions.associate("removeAllComments", debouncedFunctions.removeAllComments);
Office.actions.associate("convertToTable", debouncedFunctions.convertToTable);
Office.actions.associate("convertToFlowchart", debouncedFunctions.convertToFlowchart);
Office.actions.associate("convertToList", debouncedFunctions.convertToList);
Office.actions.associate("convertToEquation", debouncedFunctions.convertToEquation);