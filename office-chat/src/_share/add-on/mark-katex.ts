
import katex from 'katex';
import { marked } from 'marked'
import { mml2omml } from "./mathml2omml";
import { Footnote } from 'chat-list/types/api/doc';
/**
 * 将LaTeX公式转换为MathML
 * @param {string} latex LaTeX公式
 * @returns {string} MathML字符串
 */
function latexToMathML(latex: string) {
    try {
        // const container = document.createElement('div');
        const result = katex.renderToString(latex, {
            throwOnError: true,
            output: 'mathml'
        });
        return result.replace(/^<span class="katex">/, '').replace(/<\/span>$/, '')
    } catch (error) {
        console.error('LaTeX conversion error:', error);
        return `[Error converting equation: ${latex}]`;
    }
}

/**
 * 将MathML转换为Word OOXML公式
 * @param {string} mathML MathML字符串
 * @returns {string} Word OOXML字符串
 */
function mathMLToWordOOXML(mathML): string {
    // 移除XML声明和DOCTYPE
    mathML = mathML.replace(/<\?xml[^>]*\?>/, "")
        .replace(/<!DOCTYPE[^>]*>/, "");
    const ooxml = mml2omml(mathML);
    console.log(ooxml)
    return ooxml as unknown as string;
    // return '';
}

/**
 * 处理文本中的数学公式
 * @param {string} text Markdown文本
 * @returns {string} 处理后的文本
 */
function processEquations(text) {
    const equations: any[] = [];

    // 处理块级公式 ($$...$$)
    text = text.replace(/\$\$([\s\S]*?)\$\$/g, (match, latex) => {
        const mathML = latexToMathML(latex.trim());
        const ooxml = mathMLToWordOOXML(mathML);

        equations.push({
            type: 'block',
            ooxml,
            placeholder: `<p math="true">EQUATION_${equations.length}</p>`
        });
        return `<p math="true">EQUATION_${equations.length - 1}</p>`;
    });

    // 处理行内公式 ($...$)
    text = text.replace(/\$([^\$]*?)\$/g, (match, latex) => {
        const mathML = latexToMathML(latex.trim());
        const ooxml = mathMLToWordOOXML(mathML);
        equations.push({
            type: 'inline',
            ooxml,
            placeholder: `<span math="true">EQUATION_${equations.length}</span>`
        });
        return `<span math="true">EQUATION_${equations.length - 1}</span>`;
    });

    return { text, equations };
}

/**
 * 转换HTML为OOXML
 * @param {string} html HTML字符串
 * @returns {string} OOXML字符串
 */
function htmlToOOXML(html: string = '', equations: any[]) {
    // 创建临时DOM元素来解析HTML
    const div = document.createElement('div');
    div.innerHTML = html;

    let ooxml = '';

    // 递归处理DOM节点
    function processNode(node: HTMLElement) {
        switch (node.nodeType) {
            case Node.ELEMENT_NODE:
                switch (node.tagName.toLowerCase()) {
                    case 'p':
                        // 获取属性
                        const isMath = node.getAttribute('math');
                        if (isMath) {
                            debugger;
                            const index = parseInt(node.textContent.replace('EQUATION_', ''));
                            console.log(index)
                            if (equations[index]) {
                                return `<w:p><w:r>${equations[index].ooxml}</w:r></w:p>`;
                            }
                        }
                        return `<w:p>${Array.from(node.childNodes).map(processNode).join('')}</w:p>`;
                    case 'h1':
                    case 'h2':
                    case 'h3':
                    case 'h4':
                    case 'h5':
                    case 'h6':
                        const level = node.tagName[1];
                        return `<w:p><w:pPr><w:pStyle w:val="Heading${level}"/></w:pPr><w:r><w:t>${node.textContent}</w:t></w:r></w:p>`;
                    case 'strong':
                    case 'b':
                        return `<w:r><w:rPr><w:b/></w:rPr><w:t>${node.textContent}</w:t></w:r>`;
                    case 'em':
                    case 'i':
                        return `<w:r><w:rPr><w:i/></w:rPr><w:t>${node.textContent}</w:t></w:r>`;
                    // case 'ul':
                    //     return `<w:p>${Array.from(node.children).map((li, i) => {

                    //         return `<w:r><w:t>• ${li.textContent}</w:t></w:r>`
                    //     }).join('</w:p><w:p>')}</w:p>`;
                    // case 'ol':
                    //     return `<w:p>${Array.from(node.children).map((li, i) => {

                    //         return `<w:r><w:t>${i + 1}. ${li.textContent}</w:t></w:r>`
                    //     }).join('</w:p><w:p>')}</w:p>`;
                    case 'ul':
                    case 'ol':
                        const items = Array.from(node.children).map((li, i) => {
                            return `<w:r><w:t>${node.tagName === 'ol' ? `${i + 1}.` : '•'} ${processNode(li)}</w:t></w:r>`;
                        }).join('</w:p><w:p>');
                        return `<w:p>${items}</w:p>`;
                    case 'span':
                        const isInlineMath = node.getAttribute('math');
                        if (isInlineMath) {
                            const index = parseInt(node.textContent.replace('EQUATION_', ''));
                            if (equations[index]) {
                                return `<w:r>${equations[index].ooxml}</w:r>`;
                            }
                        }
                        return `<w:r><w:t>${node.textContent}</w:t></w:r>`;
                    default:
                        return Array.from(node.childNodes).map(processNode).join('');
                }
            case Node.TEXT_NODE:
                if (node.textContent.trim()) {
                    return `<w:r><w:t>${node.textContent}</w:t></w:r>`;
                }
                return '';
            default:
                return '';
        }
    }

    return Array.from(div.childNodes).map(processNode).join('');
}

/**
 * 将Markdown转换为Word OOXML
 * @param {string} markdown Markdown文本
 * @returns {string} Word OOXML字符串
 */
function markdownToWordOOXML(markdown) {
    // 处理数学公式

    const { text, equations } = processEquations(markdown);
    console.log(text)
    // 转换Markdown为HTML
    let html = marked(text) as string;
    console.log(html)
    // 转换HTML为OOXML
    let ooxml = `
        <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
            <w:body>
                ${htmlToOOXML(html, equations)}
            </w:body>
        </w:document>`;

    // 替换公式占位符
    // equations.forEach((eq, index) => {
    //     ooxml = ooxml.replace(
    //         `EQUATION_${index}`,
    //         eq.ooxml
    //     );
    // });

    return ooxml;
}

/**
 * 将Markdown插入到Word文档中
 * @param {string} markdown Markdown文本
 */
export async function insertMarkdown(markdown: string) {
    try {
        const sanitizedMarkdown = markdown
            .replace(/\\\$[\n\r\s]*/g, "$$")
            .replace(/<latex>[\n\r\s]*|[\n\r\s]*<\/latex>/g, "$$")
            .replace(/\\\[[\n\r\s]*|[\n\r\s]*\\\]/g, "$$")
            .replace(/\\\([\n\r\s]*|[\n\r\s]*\\\)/g, "$$");

        // 转换Markdown为OOXML
        const ooxml = markdownToWordOOXML(sanitizedMarkdown);

        // 包装OOXML
        const packagedOoxml = `
        <pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">
          <pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml" pkg:padding="512">
            <pkg:xmlData>
              <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
              </Relationships>
            </pkg:xmlData>
          </pkg:part>
          <pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
            <pkg:xmlData>
            ${ooxml}
            </pkg:xmlData>
          </pkg:part>
        </pkg:package>`;

        console.log(packagedOoxml)

        // 插入到Word
        await Word.run(async (context) => {
            const range = context.document.getSelection();
            range.insertOoxml(packagedOoxml, Word.InsertLocation.replace);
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