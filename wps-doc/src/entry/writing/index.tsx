/// <reference types="wps-jsapi-declare" />
import { PromptType, callPrompt } from './util'
/* global global, Office, self, window */
import { insertMarkdown, insertFootnoteToDoc } from '../../_share/add-on/mark-katex';
import { extractJsonDataFromMd, sleep, StreamingMarkdownProcessor } from 'chat-list/utils';
import api from '@api/index';
import { getCurrentModelConfig } from 'chat-list/local/local';
import docAPi from "@api/doc";
import { DEFAULT_MODEL } from 'chat-list/config/llm';

export async function generate(name: PromptType, event: any, position: string = 'after') {
  // Variable to store the notification UI element reference
  let writingNotification = null;

  try {
    const text = await docAPi.getSelectedText();
    if (!text.trim()) {
      return "";
    }

    // Create and insert "writing" notification
    // First get the document and selection objects
    const doc = window.Application.ActiveDocument;
    const selection = doc.Application.Selection;
    const selectionEndPos = selection.End;

    // Create a range at the end of the selection
    const notificationRange = doc.Range(selectionEndPos, selectionEndPos) as any;

    // Insert a paragraph break first to move to a new line
    notificationRange.InsertParagraph();

    // Now add our notification text in a new paragraph
    writingNotification = doc.Paragraphs.Add(notificationRange) as any;
    writingNotification.Range.Text = "Writing...";
    writingNotification.Range.Font.Bold = true;

    // 创建Markdown处理器实例
    const markdownProcessor = new StreamingMarkdownProcessor();
    const { apiKey } = await getCurrentModelConfig();
    await callPrompt(name, text, {
      model: apiKey ? undefined : DEFAULT_MODEL,
      stream: true,
      temperature: 0.8
    },
      async (done, result) => {
        // console.log(result.delta?.content)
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

  } catch (error) {
    // 输出异常
    // const selection = context.document.getSelection();
    // selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);

    // console.error(error);
    console.error('Generate content error:', error);
  } finally {
    // Always remove the writing notification when done, regardless of success or error
    if (writingNotification) {
      writingNotification.Range.Delete();
    }
  }
}


async function makeLonger(event: any) {
  return await generate('make_longer', event, 'Replace')
}

async function makeShorter(event: any) {
  return await generate('make_shorter', event, 'Replace')
}

async function summarize(event: any) {
  return await generate('summarize', event)
}

async function contineWrite(event: any) {
  return await generate('contine_write', event)
}

async function refine(event: any) {
  return await generate('refine', event, 'Replace')
}

export async function spellCheck() {
  // Variable to store the notification UI element reference
  let checkingNotification = null;

  try {
    // WPS uses direct API calls instead of run context pattern
    const doc = window.Application.ActiveDocument;

    // Get the current selection
    const selection = doc.Application.Selection;

    // Check if selection is empty and return early if it is
    if (selection.Text === "") {
      return "";
    }

    // Create and insert "checking" notification
    // Insert notification on a new line after the selected content
    const selectionEndPos = selection.End;

    // Create a range at the end of the selection
    const notificationRange = doc.Range(selectionEndPos, selectionEndPos) as any;

    // Insert a paragraph break first to move to a new line
    notificationRange.InsertParagraph();

    // Now add our notification text in a new paragraph
    checkingNotification = doc.Paragraphs.Add(notificationRange) as any;
    checkingNotification.Range.Text = "Checking spelling ...";
    checkingNotification.Range.Font.Bold = true;

    const text = selection.Text;

    // Store the original selection range for later use
    const originalRange = selection.Range;

    // Get the API key from configuration
    const { apiKey } = await getCurrentModelConfig();

    // Call AI model to check spelling and grammar
    const result = await callPrompt('spell_check', text, {
      model: apiKey ? undefined : DEFAULT_MODEL,
      stream: false,
      temperature: 0.8
    });

    if (result) {
      // Extract JSON data from markdown response
      const comment = extractJsonDataFromMd(result);
      const { comments = [] } = comment;
      console.log('Corrections to apply:', comments);

      // Process each correction suggestion
      for (let i = 0; i < comments.length; i++) {
        const { original, suggestion, corrected, type } = comments[i];

        if (!original || !corrected) {
          console.log('Skipping invalid correction item:', comments[i]);
          continue; // Skip invalid entries
        }

        // Find all instances of the original text within the selection
        const rangeStart = originalRange.Start;
        const rangeEnd = originalRange.End;

        // Create a search range covering the original selection
        let searchRange = doc.Range(rangeStart, rangeEnd) as any;

        // Configure Find options
        searchRange.Find.ClearFormatting();
        searchRange.Find.Forward = true;
        searchRange.Find.MatchCase = true;
        searchRange.Find.MatchWholeWord = true;

        // searchRange.Find.MatchWholeWord = false;
        console.log('Searching for:', searchRange.Find);

        // Execute the find operation with the original misspelled word
        // In WPS API, Find.Execute returns boolean (true if found) not a range
        let found = (searchRange.Find.Execute as any)(original);

        // Process all occurrences of the misspelled word
        while (found) {
          // The searchRange itself is updated when text is found
          // Replace text with corrected version
          searchRange.Text = corrected;

          // Add comment explaining the correction
          console.log(`Adding comment: ${original} -> ${corrected}`);
          doc.Comments.Add(searchRange, `"${original}" -> "${corrected}"`);

          // Look for next instance within the selection
          // We need to get the current position after replacing text
          const currentPos = searchRange.End;

          // Create new search range from current position to end of original selection
          searchRange = doc.Range(currentPos, rangeEnd) as any;

          // Configure Find options again for the next search
          searchRange.Find.ClearFormatting();
          searchRange.Find.Forward = true;
          searchRange.Find.MatchCase = true;
          searchRange.Find.MatchWholeWord = true;

          // Execute find for the next occurrence of the original word
          found = (searchRange.Find.Execute as any)(original);

          // Brief pause between operations to avoid blocking the UI
          await sleep(500);
        }
      }

      // Restore the original selection
      originalRange.Select();

      console.log('Spell check completed successfully');
    }
  } catch (error) {
    // Log error to console for debugging
    console.error('Spell check error:', error);

    // Optionally, you could display an error notification to the user
    // through WPS's notification system if available
  } finally {
    // Always remove the checking notification when done, regardless of success or error
    if (checkingNotification) {
      checkingNotification.Range.Delete();
    }
  }
}

// Helper function to pause execution

export async function grammarCheck(event: any) {
  // Variable to store the notification UI element reference
  let checkingNotification = null;

  try {
    // WPS uses direct API calls instead of run context pattern
    const doc = window.Application.ActiveDocument;

    // Get the current selection
    const selection = doc.Application.Selection;

    // Check if selection is empty and return early if it is
    if (selection.Text === "") {
      return "";
    }

    // Create and insert "checking" notification
    // Insert notification on a new line after the selected content
    const selectionEndPos = selection.End;

    // Create a range at the end of the selection
    const notificationRange = doc.Range(selectionEndPos, selectionEndPos) as any;

    // Insert a paragraph break first to move to a new line
    notificationRange.InsertParagraph();

    // Now add our notification text in a new paragraph
    checkingNotification = doc.Paragraphs.Add(notificationRange) as any;
    checkingNotification.Range.Text = "Checking grammar...";
    checkingNotification.Range.Font.Bold = true;
    checkingNotification.Range.Font.Color = 255; // Red color in WPS (RGB value)

    const text = selection.Text;

    // Store the original selection range for later use
    const originalRange = selection.Range;

    // Get the API key from configuration
    const { apiKey } = await getCurrentModelConfig();

    // Call AI model to check spelling and grammar
    const result = await callPrompt('spell_grammar', text, {
      model: apiKey ? undefined : DEFAULT_MODEL,
      stream: false,
      temperature: 0.8
    });

    if (result) {
      // Extract JSON data from markdown response
      const comment = extractJsonDataFromMd(result);
      const { comments = [] } = comment;
      console.log('Corrections to apply:', comments);

      // Process each correction suggestion
      for (let i = 0; i < comments.length; i++) {
        const { original, suggestion, corrected, type } = comments[i];

        if (!original || !corrected) {
          console.log('Skipping invalid correction item:', comments[i]);
          continue; // Skip invalid entries
        }

        // Find all instances of the original text within the selection
        const rangeStart = originalRange.Start;
        const rangeEnd = originalRange.End;

        // Create a search range covering the original selection
        let searchRange = doc.Range(rangeStart, rangeEnd) as any;

        // Configure Find options
        searchRange.Find.ClearFormatting();
        searchRange.Find.Forward = true;
        searchRange.Find.MatchCase = true;
        searchRange.Find.MatchWholeWord = false;

        // searchRange.Find.MatchWholeWord = false;
        console.log('Searching for:', searchRange.Find);

        // Execute the find operation with the original misspelled word
        // In WPS API, Find.Execute returns boolean (true if found) not a range
        let found = (searchRange.Find.Execute as any)(original);

        // Process all occurrences of the misspelled word
        while (found) {
          // The searchRange itself is updated when text is found
          // Replace text with corrected version
          searchRange.Text = corrected;

          // Add comment explaining the correction
          console.log(`Adding comment: ${original} -> ${corrected}`);
          doc.Comments.Add(searchRange, suggestion);

          // Look for next instance within the selection
          // We need to get the current position after replacing text
          const currentPos = searchRange.End;

          // Create new search range from current position to end of original selection
          searchRange = doc.Range(currentPos, rangeEnd) as any;

          // Configure Find options again for the next search
          searchRange.Find.ClearFormatting();
          searchRange.Find.Forward = true;
          searchRange.Find.MatchCase = true;
          searchRange.Find.MatchWholeWord = false;

          // Execute find for the next occurrence of the original word
          found = (searchRange.Find.Execute as any)(original);

          // Brief pause between operations to avoid blocking the UI
          await sleep(500);
        }
      }

      // Restore the original selection
      originalRange.Select();

      console.log('Grammar check completed successfully');
    }
  } catch (error) {
    // Log error to console for debugging
    console.error('Grammar check error:', error);

    // Optionally, you could display an error notification to the user
    // through WPS's notification system if available
  } finally {
    // Always remove the checking notification when done, regardless of success or error
    if (checkingNotification) {
      checkingNotification.Range.Delete();
    }
  }
}

export async function addCitation(event: any) {
  // return await generate('add_citation', event)
  // const name = 'add_citation';
  // try {
  //   await Word.run(async (context) => {
  //     const selection = context.document.getSelection();
  //     selection.load(['isEmpty', 'text']);
  //     await context.sync();

  //     if (selection.isEmpty) {
  //       return "";
  //     }

  //     const text = selection.text;
  //     let range = selection.insertText('Searching...\n', Word.InsertLocation.after);
  //     await context.sync();
  //     const { apiKey } = await getCurrentModelConfig();
  //     const result = await callPrompt(name, text, {
  //       model: apiKey ? undefined : 'gpt-4o-mini',
  //       stream: false,
  //       temperature: 0.8
  //     });
  //     if (result) {
  //       const footNote = extractJsonDataFromMd(result);
  //       const title = footNote.title;
  //       const papers = await api.searchScholar({
  //         keyword: title,
  //       })
  //       if (papers.length > 0) {
  //         const paper = papers[0];
  //         const url = paper.link || paper.pdfUrl;
  //         footNote.url = url;
  //       }
  //       await insertFootnoteToDoc(footNote, selection);
  //     }
  //     range.delete();
  //     return context.sync();
  //   });

  // } catch (error) {
  //   await Word.run(async (context) => {
  //     // 输出异常
  //     const selection = context.document.getSelection();
  //     selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
  //     await context.sync();
  //   });
  //   console.error(error);
  // } finally {
  //   event.completed();
  // }
}

export async function reviewComment(event: any) {
  //review_comment
  // try {
  //   await Word.run(async (context) => {
  //     const selection = context.document.getSelection();
  //     selection.load(['isEmpty', 'text']);
  //     await context.sync();

  //     if (selection.isEmpty) {
  //       return "";
  //     }
  //     const text = selection.text;
  //     const messageRange = selection.insertText('Reviewing...\n', Word.InsertLocation.after);

  //     await context.sync();
  //     const { apiKey } = await getCurrentModelConfig();
  //     const result = await callPrompt('review_comment', text, {
  //       model: apiKey ? undefined : 'gpt-4o-mini',
  //       stream: false,
  //       temperature: 0.8
  //     });
  //     if (result) {
  //       const comment = extractJsonDataFromMd(result);
  //       const { comments = [] } = comment;

  //       for (let i = 0; i < comments.length; i++) {
  //         const { original, suggestion, type } = comments[i];
  //         const ranges = selection.search(original);
  //         ranges.load('items');
  //         await context.sync();
  //         for (let range of ranges.items) {
  //           // add comment
  //           range.insertComment(suggestion);
  //         }
  //         await context.sync();
  //         await sleep(1000);
  //       }
  //     }
  //     messageRange.delete();
  //   });

  // } catch (error) {
  //   await Word.run(async (context) => {
  //     // 输出异常
  //     const selection = context.document.getSelection();
  //     selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
  //     await context.sync();
  //   });
  //   console.error(error);
  // } finally {
  //   event.completed();
  // }
}

export async function correctComment(event: any) {
  // try {
  //   await Word.run(async (context) => {
  //     const selection = context.document.getSelection();
  //     selection.load(['isEmpty', 'text']);
  //     await context.sync();

  //     if (selection.isEmpty) {
  //       return "";
  //     }
  //     const text = selection.text;
  //     const messageRange = selection.insertText('Correcting...\n', Word.InsertLocation.after);

  //     await context.sync();
  //     const { apiKey } = await getCurrentModelConfig();
  //     const result = await callPrompt('correct_comment', text, {
  //       model: apiKey ? undefined : 'gpt-4o-mini',
  //       stream: false,
  //       temperature: 0.8
  //     });
  //     if (result) {
  //       const comment = extractJsonDataFromMd(result);
  //       const { comments = [] } = comment;

  //       for (let i = 0; i < comments.length; i++) {
  //         const { original, suggestion, corrected, type } = comments[i];
  //         const ranges = selection.search(original);
  //         ranges.load('items');
  //         await context.sync();
  //         for (let range of ranges.items) {
  //           // replace text
  //           range.insertText(corrected, Word.InsertLocation.replace);
  //           // add comment
  //           range.insertComment(suggestion);
  //         }
  //         await context.sync();
  //         await sleep(1000);
  //       }
  //     }
  //     messageRange.delete();
  //   });

  // } catch (error) {
  //   await Word.run(async (context) => {
  //     // 输出异常
  //     const selection = context.document.getSelection();
  //     selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
  //     await context.sync();
  //   });
  //   console.error(error);
  // } finally {
  //   event.completed();
  // }
}

export async function detecAIComment(event: any) {
  // try {
  //   await Word.run(async (context) => {
  //     const selection = context.document.getSelection();
  //     selection.load(['isEmpty', 'text']);
  //     await context.sync();

  //     if (selection.isEmpty) {
  //       return "";
  //     }
  //     const text = selection.text;
  //     const messageRange = selection.insertText('Detecting...\n', Word.InsertLocation.after);

  //     await context.sync();
  //     const { apiKey } = await getCurrentModelConfig();
  //     const result = await callPrompt('detect', text, {
  //       model: apiKey ? undefined : 'gpt-4o-mini',
  //       stream: false,
  //       temperature: 0.8
  //     });
  //     if (result) {
  //       const comment = extractJsonDataFromMd(result);
  //       // console.log(comment);
  //       const { comments = [] } = comment;

  //       for (let i = 0; i < comments.length; i++) {
  //         const { sentences, explanation } = comments[i];
  //         const ranges = selection.search(sentences);
  //         ranges.load('items');

  //         await context.sync();
  //         if (!ranges.items.length) {
  //           continue;
  //         }
  //         for (let range of ranges.items) {
  //           // add comment
  //           range.insertComment(explanation);
  //         }
  //         await context.sync();
  //         await sleep(1000);
  //       }
  //     }
  //     messageRange.delete();
  //   });

  // } catch (error) {
  //   await Word.run(async (context) => {
  //     // 输出异常
  //     const selection = context.document.getSelection();
  //     selection.insertText(`Sorry, there was an error.\n` + error.toString(), Word.InsertLocation.after);
  //     await context.sync();
  //   });
  //   console.error(error);
  // } finally {
  //   event.completed();
  // }
}

export async function paraphrase(event: any) {
  return await generate('rephrase', event, 'Replace')
}

export async function convertToTable(event: any) {
  return await generate('convert_to_table', event)
}

export async function convertToFlowchart(event: any) {
  return await generate('convert_to_flowchart', event)
}

export async function convertToList(event: any) {
  return await generate('convert_to_list', event)
}

export async function convertToEquation(event: any) {
  return await generate('convert_to_equation', event)
}

/**
 * Removes all comments from the active document in WPS
 * @param event Event object passed from the caller
 * @returns {Promise<void>}
 */
export async function removeAllComments(event: any) {
  try {
    // Get access to the active document through WPS API
    const doc = window.Application.ActiveDocument;

    // Check if the document exists
    if (!doc) {
      console.error("No active document found");
      return;
    }

    // Get all comments in the document
    const comments = doc.Comments;

    // Check if there are any comments to delete
    if (!comments || comments.Count === 0) {
      console.log("No comments found in the document");
      return;
    }

    console.log(`Removing ${comments.Count} comments from document`);

    // In WPS API, we need to delete comments in reverse order
    // because the collection is reindexed after each deletion
    for (let i = comments.Count; i >= 1; i--) {
      try {
        // Delete comment at index i (WPS collections are 1-indexed)
        comments.Item(i).Delete();

        // Optional: Add a small delay to avoid UI freezing for large documents
        if (i % 10 === 0) {
          await sleep(50); // Sleep every 10 deletions
        }
      } catch (commentError) {
        console.error(`Error removing comment at index ${i}:`, commentError);
        // Continue with next comment even if one fails
      }
    }

    console.log("All comments have been removed");

    // If event has a completed method, call it
    if (event && typeof event.completed === 'function') {
      event.completed();
    }

  } catch (error: any) {
    console.error("Error in removeAllComments function:", error);

    // If event has a error method, call it
    if (event && typeof event.error === 'function') {
      event.error("Failed to remove comments: " + error.message);
    }
  }
}

// async function makeTitles(event: any) {
//   return await generate('make_titles', event)
// }

// Office.actions.associate("makeTitles", makeTitles);

export default {
  makeLonger,
  makeShorter,
  summarize,
  contineWrite,
  refine,
  paraphrase,
  addCitation,
  spellCheck,
  grammarCheck,
  removeAllComments,
  convertToTable,
  convertToFlowchart,
  convertToList,
  convertToEquation
}