import JSZip from 'jszip';

export const convertBase64ToOoxml = async (
    base64String: string
): Promise<string> => {
    try {
        // 1. 将base64转换为二进制数据
        const binaryString = atob(base64String);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }

        // 2. 使用JSZip解压Word文档
        const zip = await JSZip.loadAsync(bytes);

        // 3. 构建Flat OPC格式的XML
        const flatOpcXml = await buildFlatOpcXml(zip);

        return flatOpcXml;

    } catch (error) {
        console.error('处理Word文档时出错:', error);
        throw error;
    }
};

// 移除XML声明和空白字符
function removeXmlDeclaration(xmlContent: string): string {
    if (!xmlContent) return xmlContent;
    
    // 移除XML声明（包括各种变体）
    const cleanedContent = xmlContent
        .replace(/<\?xml\s+version\s*=\s*["'][\d.]+["']\s+encoding\s*=\s*["'][^"']+["']\s*\?>\s*/gi, '')
        .replace(/<\?xml\s+version\s*=\s*["'][\d.]+["']\s+standalone\s*=\s*["'][^"']+["']\s*\?>\s*/gi, '')
        .replace(/<\?xml\s+version\s*=\s*["'][\d.]+["']\s*\?>\s*/gi, '')
        .replace(/<\?xml[^?]*\?>\s*/gi, '')
        .trim();
    
    return cleanedContent;
}

// 构建Flat OPC格式的XML
async function buildFlatOpcXml(zip: JSZip): Promise<string> {
    // XML声明和根元素
    let flatOpcXml = `<?xml version="1.0" standalone="yes"?>
<?mso-application progid="Word.Document"?>
<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">`;

    // 添加关系文件
    const relsContent = await zip.file('_rels/.rels')?.async('text');
    if (relsContent) {
        flatOpcXml += `
    <pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml" pkg:padding="512">
        <pkg:xmlData>
            ${removeXmlDeclaration(relsContent)}
        </pkg:xmlData>
    </pkg:part>`;
    }

    // 添加主文档
    const documentContent = await zip.file('word/document.xml')?.async('text');
    if (documentContent) {
        flatOpcXml += `
    <pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(documentContent)}
        </pkg:xmlData>
    </pkg:part>`;
    }

    // 添加样式文件（如果存在）
    const stylesContent = await zip.file('word/styles.xml')?.async('text');
    if (stylesContent) {
        flatOpcXml += `
    <pkg:part pkg:name="/word/styles.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(stylesContent)}
        </pkg:xmlData>
    </pkg:part>`;
    }

    // 添加字体表文件（如果存在）
    const fontTableContent = await zip.file('word/fontTable.xml')?.async('text');
    if (fontTableContent) {
        flatOpcXml += `
    <pkg:part pkg:name="/word/fontTable.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(fontTableContent)}
        </pkg:xmlData>
    </pkg:part>`;
    }

    // 添加设置文件（如果存在）
    const settingsContent = await zip.file('word/settings.xml')?.async('text');
    if (settingsContent) {
        flatOpcXml += `
    <pkg:part pkg:name="/word/settings.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(settingsContent)}
        </pkg:xmlData>
    </pkg:part>`;
    }

    // 添加Web设置文件（如果存在）
    const webSettingsContent = await zip.file('word/webSettings.xml')?.async('text');
    if (webSettingsContent) {
        flatOpcXml += `
    <pkg:part pkg:name="/word/webSettings.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.webSettings+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(webSettingsContent)}
        </pkg:xmlData>
    </pkg:part>`;
    }

    // 添加Word关系文件
    const wordRelsContent = await zip.file('word/_rels/document.xml.rels')?.async('text');
    if (wordRelsContent) {
        flatOpcXml += `
    <pkg:part pkg:name="/word/_rels/document.xml.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml" pkg:padding="256">
        <pkg:xmlData>
            ${removeXmlDeclaration(wordRelsContent)}
        </pkg:xmlData>
    </pkg:part>`;
    }

    // 添加主题文件（如果存在）
    const themeContent = await zip.file('word/theme/theme1.xml')?.async('text');
    if (themeContent) {
        flatOpcXml += `
    <pkg:part pkg:name="/word/theme/theme1.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.theme+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(themeContent)}
        </pkg:xmlData>
    </pkg:part>`;
    }

    // 处理图片和媒体文件
    const mediaFiles = Object.keys(zip.files).filter(fileName =>
        fileName.startsWith('word/media/') &&
        !zip.files[fileName].dir
    );

    for (const mediaFile of mediaFiles) {
        const mediaContent = await zip.file(mediaFile)?.async('base64');
        if (mediaContent) {
            const extension = mediaFile.split('.').pop()?.toLowerCase();
            let contentType = 'application/octet-stream';

            // 根据文件扩展名确定MIME类型
            switch (extension) {
                case 'png':
                    contentType = 'image/png';
                    break;
                case 'jpg':
                case 'jpeg':
                    contentType = 'image/jpeg';
                    break;
                case 'gif':
                    contentType = 'image/gif';
                    break;
                case 'emf':
                    contentType = 'image/x-emf';
                    break;
                case 'wmf':
                    contentType = 'image/x-wmf';
                    break;
            }

            flatOpcXml += `
    <pkg:part pkg:name="/${mediaFile}" pkg:contentType="${contentType}" pkg:compression="store">
        <pkg:binaryData>
            ${mediaContent}
        </pkg:binaryData>
    </pkg:part>`;
        }
    }

    // 关闭根元素
    flatOpcXml += `
</pkg:package>`;

    return flatOpcXml;
}