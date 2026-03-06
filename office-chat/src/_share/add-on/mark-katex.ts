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
        await Word.run(async (context) => {
            const body = context.document.body;
            const ooxmls = await markdownToWordOOXML(markdown, style);

            // 过滤掉空块
            const validBlocks = ooxmls.filter(({ ooxml, html }) => ooxml || html);
            if (!validBlocks.length) return;

            // 记录所有锚点段落，插入完成后统一删除
            const anchorParas: Word.Paragraph[] = [];

            // 插入起始锚点
            const firstAnchor = body.insertParagraph('', Word.InsertLocation.end);
            anchorParas.push(firstAnchor);
            await context.sync();

            let currentRange: Word.Range = firstAnchor.getRange(Word.RangeLocation.whole);
            await context.sync();

            for (let i = 0; i < validBlocks.length; i++) {
                const { ooxml, html } = validBlocks[i];

                if (ooxml) {
                    currentRange = currentRange.insertOoxml(ooxml, Word.InsertLocation.after);
                    await context.sync();
                } else if (html) {
                    currentRange = currentRange.insertHtml(html, Word.InsertLocation.after);
                    await context.sync();
                }

                // 非最后一块：插入隔断锚点，插完后会被删除
                if (i < validBlocks.length - 1) {
                    const sep = body.insertParagraph('', Word.InsertLocation.end);
                    anchorParas.push(sep);
                    await context.sync();
                    currentRange = sep.getRange(Word.RangeLocation.whole);
                    await context.sync();
                }
            }

            // 删除所有锚点空段落
            for (const para of anchorParas) {
                para.delete();
            }

            currentRange.select(Word.SelectionMode.end);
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