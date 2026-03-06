import { Footnote } from 'chat-list/types/api/doc';
import { WordStyleConfig } from 'chat-list/types/word-style';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';

export const insertOoxmlBlock = async (ooxml: string, range: Word.Range) => {
    try {
        // 插入到Word
        return await Word.run(async (context) => {
            let selectRange = range || context.document.getSelection();
            selectRange = selectRange.insertOoxml(ooxml, Word.InsertLocation.after);
            await context.sync();
            return selectRange;
        });
    } catch (error) {
        console.error('Error inserting markdown:', error);
        throw error;
    }
}

/**
 * 将Markdown插入到Word文档中
 * @param {string} markdown Markdown文本
 */
export async function insertMarkdown(markdown: string, style?: WordStyleConfig) {
    try {
        const sanitizedMarkdown = markdown;
        await Word.run(async (context) => {
            let range = context.document.getSelection();

            // 转换Markdown为OOXML
            const ooxmls = await markdownToWordOOXML(sanitizedMarkdown, style);

            for (let i = 0; i < ooxmls.length; i++) {
                const { ooxml, html } = ooxmls[i];
                if (!ooxml && !html) continue;

                if (ooxml) {
                    // insertOoxml 返回的 range 覆盖的是刚插入的内容区域。
                    // 直接在它的 after 位置继续插入，Word 会在两块 OOXML
                    // 的段落边界处发生合并。
                    // 解决方法：先 load paragraphs，然后取最后一段的末尾
                    // 作为下一次插入的锚点，确保插入点在独立的段落边界之后。
                    const inserted = range.insertOoxml(ooxml, Word.InsertLocation.after);
                    await context.sync();

                    // 取插入区域最后一个段落的末尾 range，作为下一块的起点
                    // 这样下一次 insertOoxml 是在一个已存在的段落末尾 "after"，
                    // Word 不会再把两块内容的首尾段落粘合在一起
                    inserted.load('paragraphs');
                    await context.sync();

                    const paragraphs = inserted.paragraphs;
                    paragraphs.load('items');
                    await context.sync();

                    const lastPara = paragraphs.items[paragraphs.items.length - 1];
                    range = lastPara.getRange(Word.RangeLocation.end);
                    await context.sync();

                } else if (html) {
                    range = range.insertHtml(html, Word.InsertLocation.after);
                    range = range.insertText("", Word.InsertLocation.after);
                    await context.sync();
                }
            }

            // 把光标移动到最终位置，不选中文本
            const emptyRange = range.insertText("", Word.InsertLocation.after);
            emptyRange.select();
            await context.sync();
        });
    } catch (error) {
        console.error('Error inserting markdown:', error);
        throw error;
    }
}


export async function insertFootnoteToDoc(footnote: Footnote, range: Word.Range) {
    const context = range.context;
    const footnoteElement = range.insertFootnote("");
    context.trackedObjects.add(footnoteElement);
    const footnoteBody = footnoteElement.body.paragraphs.getFirst();

    await context.sync();

    const authors = footnote.authors.map((author) => `${author.lastName}, ${author.initials}`).join(", ");
    footnoteBody.insertText(`${authors} (${footnote.year})`, "End").font.italic = false;
    const title = footnoteBody.insertText(` ${footnote.title}`, "End");
    title.font.italic = false;
    title.hyperlink = footnote.url;

    if (footnote.journal) {
        const journalInfo = [footnote.journal.name, footnote.journal.volume].filter(Boolean).join(" ");
        footnoteBody.insertText(` ${journalInfo}`, "End").font.italic = true;

        if (footnote.journal.pages) {
            footnoteBody.insertText(`, ${footnote.journal.pages}`, "End").font.italic = false;
        }
    }

    await context.sync();
}