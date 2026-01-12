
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

// async function insertImageHtml(text: string, range: Word.Range): Promise<Word.Range> {
//     // 提取图片的src属性值
//     const src = /<img[^>]+src="([^">]+)"/.exec(text);
//     const url = src && src[1]; // 提取图片URL
//     const img = url.split(',')[1];
//     const picture = range.insertInlinePictureFromBase64(img, Word.InsertLocation.after);
//     picture.load(['altTextTitle', 'altTextDescription', 'width', 'height']);

//     return picture.getRange(Word.RangeLocation.end)
// }

/**
 * 将Markdown插入到Word文档中
 * @param {string} markdown Markdown文本
 */
export async function insertMarkdown(markdown: string, style?: WordStyleConfig) {
    try {
        const sanitizedMarkdown = markdown
        // console.log(sanitizedMarkdown);
        // 插入到Word
        await Word.run(async (context) => {
            let range = context.document.getSelection();
            // 转换Markdown为OOXML
            const ooxmls = await markdownToWordOOXML(sanitizedMarkdown, style);
            for (let i = 0; i < ooxmls.length; i++) {
                const { ooxml, html } = ooxmls[i];
                // console.log(html)
                // console.log(ooxml)
                if (!ooxml && !html)
                    continue;
                if (ooxml) {
                    range = range.insertOoxml(ooxml, Word.InsertLocation.after);
                    // range = range.insertText("\n", Word.InsertLocation.after);
                } else if (html) {
                    range = range.insertHtml(html, Word.InsertLocation.after);
                    range = range.insertText("", Word.InsertLocation.after);
                }
                await context.sync();
            }
            // 把鼠标焦点移动到range后，不选择文本
            // 插入一个空文本范围并选中它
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