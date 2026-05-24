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

const insertBlockSafe = async (
    ooxml: string | undefined,
    html: string | undefined,
    currentRange: Word.Range,
    context: Word.RequestContext
): Promise<Word.Range> => {
    // 1. 优先尝试 OOXML
    if (ooxml) {
        try {
            const newRange = currentRange.insertOoxml(ooxml, Word.InsertLocation.after);
            await context.sync();
            return newRange;
        } catch (err: any) {
            console.warn('[Word Online] insertOoxml failed, falling back to HTML.', {
                error: err?.message,
                debugInfo: (err as OfficeExtension.Error)?.debugInfo,
                ooxmlSnippet: ooxml?.slice(0, 300),
            });
            // ✅ 直接用传入的 html，不需要从 OOXML 反解
        }
    }

    // 2. 用已有的 html 降级
    if (html) {
        try {
            const newRange = currentRange.insertHtml(html, Word.InsertLocation.after);
            await context.sync();
            return newRange;
        } catch (err: any) {
            console.warn('[Word Online] insertHtml also failed, falling back to plain text.', {
                error: err?.message,
                debugInfo: (err as OfficeExtension.Error)?.debugInfo,
            });
        }
    }

    // 3. 最终兜底：纯文本
    const plainText = html
        ? html.replace(/<[^>]+>/g, '')
        : (ooxml?.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) ?? [])
            .map(t => t.replace(/<[^>]+>/g, ''))
            .join('');
    const newRange = currentRange.insertText(plainText || ' ', Word.InsertLocation.after);
    await context.sync();
    return newRange;
};

/**
 * 将Markdown插入到Word文档中
 * @param {string} markdown Markdown文本
 */
export async function insertMarkdown(markdown: string, style?: WordStyleConfig) {
    try {
        if (typeof OfficeExtension !== 'undefined' && OfficeExtension.config) {
            OfficeExtension.config.extendedErrorLogging = true;
        }
        await Word.run(async (context) => {
            const ooxmls = await markdownToWordOOXML(markdown, style);

            const validBlocks = ooxmls.filter(({ ooxml, html }) => ooxml || html);
            if (!validBlocks.length) return;

            const anchorParas: Word.Paragraph[] = [];

            // 获取当前光标/选区位置
            const selection = context.document.getSelection();
            await context.sync();

            // 在光标位置插入起始锚点段落
            const firstAnchor = selection.insertParagraph('', Word.InsertLocation.after);
            anchorParas.push(firstAnchor);
            await context.sync();

            let currentRange: Word.Range = firstAnchor.getRange(Word.RangeLocation.whole);
            await context.sync();

            for (let i = 0; i < validBlocks.length; i++) {
                const { ooxml, html } = validBlocks[i];

                // if (ooxml) {
                //     currentRange = currentRange.insertOoxml(ooxml, Word.InsertLocation.after);
                //     await context.sync();
                // } else if (html) {
                //     currentRange = currentRange.insertHtml(html, Word.InsertLocation.after);
                //     await context.sync();
                // }

                currentRange = await insertBlockSafe(ooxml, html, currentRange, context);

                if (i < validBlocks.length - 1) {
                    // 在当前插入位置之后插入隔断锚点，而不是文档末尾
                    const sep = currentRange.insertParagraph('', Word.InsertLocation.after);
                    anchorParas.push(sep);
                    await context.sync();
                    currentRange = sep.getRange(Word.RangeLocation.whole);
                    await context.sync();
                }
            }

            for (const para of anchorParas) {
                para.delete();
            }

            currentRange.select(Word.SelectionMode.end);
            await context.sync();
        });
    } catch (error) {
        const debug = (error as OfficeExtension.Error)?.debugInfo;
        console.error('Error inserting markdown:', error, debug);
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