import JSZip from 'jszip';

/**
 * 解析 Flat OPC XML 格式的 OOXML,提取各个部分
 */
function parseFlatOPC(flatOpcXml: string): {
    xmlParts: Map<string, string>;
    binaryParts: Map<string, string>;
} {
    const xmlParts = new Map<string, string>();
    const binaryParts = new Map<string, string>();

    // 使用正则表达式提取所有 pkg:part
    const partRegex = /<pkg:part\s+pkg:name="([^"]+)"\s+pkg:contentType="([^"]*)"(?:\s+pkg:compression="[^"]*")?(?:\s+pkg:padding="\d+")?\s*>([\s\S]*?)<\/pkg:part>/g;

    let match;
    while ((match = partRegex.exec(flatOpcXml)) !== null) {
        const partName = match[1];
        const contentType = match[2];
        const partContent = match[3];

        // 检查是否是二进制数据
        const binaryDataMatch = /<pkg:binaryData>([\s\S]*?)<\/pkg:binaryData>/.exec(partContent);
        if (binaryDataMatch) {
            // 二进制数据 (图片等)
            const base64Data = binaryDataMatch[1].trim();
            binaryParts.set(partName, base64Data);
        } else {
            // XML 数据
            const xmlDataMatch = /<pkg:xmlData>([\s\S]*?)<\/pkg:xmlData>/.exec(partContent);
            if (xmlDataMatch) {
                const xmlContent = xmlDataMatch[1].trim();
                xmlParts.set(partName, xmlContent);
            }
        }
    }

    return { xmlParts, binaryParts };
}

/**
 * 将 Flat OPC 格式的 OOXML 转换为 Word 文档 Buffer
 */
export async function ooxmlToWordBuffer(flatOpcXml: string): Promise<ArrayBuffer> {
    const zip = new JSZip();

    // 解析 Flat OPC XML
    const { xmlParts, binaryParts } = parseFlatOPC(flatOpcXml);

    // 1. [Content_Types].xml - 需要自己构建
    const contentTypesSet = new Set<string>();
    contentTypesSet.add('<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>');
    contentTypesSet.add('<Default Extension="xml" ContentType="application/xml"/>');

    // 根据存在的部分添加 Override
    if (xmlParts.has('/word/document.xml')) {
        contentTypesSet.add('<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>');
    }
    if (xmlParts.has('/word/styles.xml')) {
        contentTypesSet.add('<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>');
    }
    if (xmlParts.has('/word/numbering.xml')) {
        contentTypesSet.add('<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>');
    }
    if (xmlParts.has('/word/settings.xml')) {
        contentTypesSet.add('<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>');
    }
    if (xmlParts.has('/word/webSettings.xml')) {
        contentTypesSet.add('<Override PartName="/word/webSettings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.webSettings+xml"/>');
    }
    if (xmlParts.has('/word/fontTable.xml')) {
        contentTypesSet.add('<Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>');
    }
    if (xmlParts.has('/docProps/core.xml')) {
        contentTypesSet.add('<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>');
    }
    if (xmlParts.has('/docProps/app.xml')) {
        contentTypesSet.add('<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>');
    }

    // 处理媒体文件 (图片等)
    binaryParts.forEach((_, partName) => {
        if (partName.startsWith('/word/media/')) {
            const ext = partName.split('.').pop()?.toLowerCase();
            if (ext === 'png') {
                contentTypesSet.add('<Default Extension="png" ContentType="image/png"/>');
            } else if (ext === 'jpg' || ext === 'jpeg') {
                contentTypesSet.add('<Default Extension="jpeg" ContentType="image/jpeg"/>');
            } else if (ext === 'gif') {
                contentTypesSet.add('<Default Extension="gif" ContentType="image/gif"/>');
            } else if (ext === 'bmp') {
                contentTypesSet.add('<Default Extension="bmp" ContentType="image/bmp"/>');
            }
        }
    });

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  ${Array.from(contentTypesSet).join('\n  ')}
</Types>`;

    zip.file('[Content_Types].xml', contentTypes);

    // 2. 添加所有从 Flat OPC 解析出的 XML 部分
    xmlParts.forEach((content, partName) => {
        // 移除开头的斜杠
        const fileName = partName.startsWith('/') ? partName.substring(1) : partName;

        // 为 XML 内容添加 XML 声明(如果还没有)
        let fileContent = content;
        if (!fileContent.trim().startsWith('<?xml')) {
            fileContent = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${content}`;
        }

        zip.file(fileName, fileContent);
    });

    // 3. 添加所有二进制数据 (图片等)
    binaryParts.forEach((base64Data, partName) => {
        // 移除开头的斜杠
        const fileName = partName.startsWith('/') ? partName.substring(1) : partName;
        let base64 = base64Data;
        // 如果 base64Data 包含 data URI 前缀,需要去掉
        if (base64Data.startsWith('data:')) {
            base64 = base64Data.split(',')[1];
        }
        const binaryString = atob(base64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }

        // 添加到 zip
        zip.file(fileName, bytes);
    });

    // 4. 如果缺少必要的文件,添加默认值

    // _rels/.rels (根关系文件)
    if (!xmlParts.has('/_rels/.rels')) {
        const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
        zip.file('_rels/.rels', rootRels);
    }

    // docProps/core.xml
    if (!xmlParts.has('/docProps/core.xml')) {
        const now = new Date().toISOString();
        const coreProps = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" 
                   xmlns:dc="http://purl.org/dc/elements/1.1/" 
                   xmlns:dcterms="http://purl.org/dc/terms/" 
                   xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:creator>Document Generator</dc:creator>
  <cp:lastModifiedBy>Document Generator</cp:lastModifiedBy>
  <cp:revision>1</cp:revision>
  <dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>
</cp:coreProperties>`;
        zip.file('docProps/core.xml', coreProps);
    }

    // docProps/app.xml
    if (!xmlParts.has('/docProps/app.xml')) {
        const appProps = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>Document Generator</Application>
  <DocSecurity>0</DocSecurity>
  <ScaleCrop>false</ScaleCrop>
  <LinksUpToDate>false</LinksUpToDate>
  <SharedDoc>false</SharedDoc>
  <HyperlinksChanged>false</HyperlinksChanged>
  <AppVersion>1.0</AppVersion>
</Properties>`;
        zip.file('docProps/app.xml', appProps);
    }

    // word/settings.xml
    if (!xmlParts.has('/word/settings.xml')) {
        const settings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:zoom w:percent="100"/>
  <w:defaultTabStop w:val="720"/>
</w:settings>`;
        zip.file('word/settings.xml', settings);
    }

    // word/webSettings.xml
    if (!xmlParts.has('/word/webSettings.xml')) {
        const webSettings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:webSettings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:optimizeForBrowser/>
</w:webSettings>`;
        zip.file('word/webSettings.xml', webSettings);
    }

    // word/fontTable.xml
    if (!xmlParts.has('/word/fontTable.xml')) {
        const fontTable = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:font w:name="Calibri">
    <w:panose1 w:val="020F0502020204030204"/>
    <w:charset w:val="00"/>
    <w:family w:val="swiss"/>
    <w:pitch w:val="variable"/>
  </w:font>
  
  <w:font w:name="Times New Roman">
    <w:panose1 w:val="02020603050405020304"/>
    <w:charset w:val="00"/>
    <w:family w:val="roman"/>
    <w:pitch w:val="variable"/>
  </w:font>
  
  <w:font w:name="Cambria">
    <w:panose1 w:val="02040503050406030204"/>
    <w:charset w:val="00"/>
    <w:family w:val="roman"/>
    <w:pitch w:val="variable"/>
  </w:font>
  
  <w:font w:name="SimSun">
    <w:altName w:val="宋体"/>
    <w:charset w:val="86"/>
    <w:family w:val="auto"/>
    <w:pitch w:val="variable"/>
  </w:font>
  
  <w:font w:name="Meiryo">
    <w:panose1 w:val="020B0604020202020204"/>
    <w:charset w:val="80"/>
    <w:family w:val="swiss"/>
    <w:pitch w:val="variable"/>
  </w:font>
  
  <w:font w:name="Malgun Gothic">
    <w:panose1 w:val="020B0503020204020204"/>
    <w:charset w:val="81"/>
    <w:family w:val="swiss"/>
    <w:pitch w:val="variable"/>
  </w:font>
  
  <w:font w:name="Amiri">
    <w:charset w:val="B2"/>
    <w:family w:val="roman"/>
    <w:pitch w:val="variable"/>
  </w:font>
  
  <w:font w:name="DFKai-SB">
    <w:charset w:val="88"/>
    <w:family w:val="decorative"/>
    <w:pitch w:val="variable"/>
  </w:font>
  
  <w:font w:name="MingLiU">
    <w:charset w:val="88"/>
    <w:family w:val="roman"/>
    <w:pitch w:val="variable"/>
  </w:font>
</w:fonts>`;
        zip.file('word/fontTable.xml', fontTable);
    }

    // 生成 ZIP Buffer
    const zipBuffer = await zip.generateAsync({
        type: 'arraybuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 9 }
    });

    return zipBuffer;
}