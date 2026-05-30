
// 第一步：插入标题和定义段落
import * as ooxmlApi from 'chat-list/utils/ooxml-tools'
import docApi from "@api/doc";

export async function getMap() {
    const ooxml = await docApi.getOoxml?.();
    if (!ooxml) {
        return `Sorry! Failed to retrieve OOXML from the document.`;
    }

    const logs: string[] = [];
    const log = (...args: any[]) => {
        logs.push(args.map(a =>
            typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)
        ).join(' '));
    };

    // Pre-parse the OOXML so the code doesn't need to
    const handle = ooxmlApi.parseOoxml(ooxml);
    const map = ooxmlApi.getOoxmlMap(handle, {
        sampleInterval: 20,
        keywords: [],
    });
    console.log(map)

}

export async function update() {
    const ooxml = await docApi.getOoxml?.();
    if (!ooxml) {
        return `Sorry! Failed to retrieve OOXML from the document.`;
    }

    const logs: string[] = [];
    const log = (...args: any[]) => {
        logs.push(args.map(a =>
            typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)
        ).join(' '));
        console.log(args)
    };

    // Pre-parse the OOXML so the code doesn't need to
    const handle = ooxmlApi.parseOoxml(ooxml);
    // 第5章的二级标题（X.X格式）应该使用styleId="20" (heading 2)
    // 5.1 主要应用领域 p[133] - 当前style=30，需要改为20
    // 5.2 适用条件分析 p[160] - 当前style=none，需要改为20
    // 5.3 局限性讨论 p[171] - 当前style=none，需要改为20

    const targets = [
        { idx: 133, text: "5.1 主要应用领域" },
        { idx: 160, text: "5.2 适用条件分析" },
        { idx: 171, text: "5.3 局限性讨论" }
    ];

    for (const t of targets) {
        console.log(t.idx)
        const styleNodes = ooxmlApi.queryOoxml(handle, `//w:p[${t.idx}]/w:pPr/w:pStyle`);
        if (styleNodes.length > 0) {
            // 已有pStyle节点，改值为20
            ooxmlApi.setAttribute(handle, `//w:p[${t.idx}]/w:pPr/w:pStyle`, "w:val", "30");
            log(`p[${t.idx}]: 修改pStyle为2`);
        } else {
            // 没有pStyle，插入
            const pprNodes = ooxmlApi.queryOoxml(handle, `//w:p[${t.idx}]/w:pPr`);
            if (pprNodes.length > 0) {
                const frag = `<w:pStyle w:val="20"/>`;
                ooxmlApi.insertFragment(handle, `//w:p[${t.idx}]/w:pPr`, "append-child", frag);
                log(`p[${t.idx}]: 插入pStyle=20`);
            }
        }

        const resultNodes = ooxmlApi.queryOoxml(handle, `//w:p[${t.idx}]/w:pPr/w:pStyle`);
        console.log(resultNodes)
    }

    const readResult = ooxmlApi.readOoxml(handle, {
        startNodePath: 'w:body/w:p[133]',
        returnMetadata: true
    });
    console.log('readOoxml result:', readResult);

    const modifiedXml = ooxmlApi.serializeOoxml(handle);
    if (docApi.updateOoxml) {
        await docApi.updateOoxml(modifiedXml);
    }
    return "done";

}

export async function getNodeOoxml() {
    const ooxml = await docApi.getOoxml?.();
    if (!ooxml) {
        return `Sorry! Failed to retrieve OOXML from the document.`;
    }

    const logs: string[] = [];
    const log = (...args: any[]) => {
        logs.push(args.map(a =>
            typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)
        ).join(' '));
        console.log(args)
    };

    // Pre-parse the OOXML so the code doesn't need to
    const handle = ooxmlApi.parseOoxml(ooxml);
    // const result = ooxmlApi.serializeNode(handle, `w:body/w:p[33]`);
    // console.log(result)
    const rawXml = ooxmlApi.serializeNode(handle, `w:body/w:p[123]`);
    const result = ooxmlApi.stripNoiseAttrs(rawXml);
    console.log(result)
    return result;
}