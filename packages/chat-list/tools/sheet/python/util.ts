import { arrayToMarkdownTable, letter2columnNum, loadScript, memoize, numberToLetter } from "chat-list/utils";
import { PyodideInterface } from 'pyodide';
import XLSX from 'xlsx';
import sheetApi from '@api/sheet';
import { getValues } from 'chat-list/service/sheet';
import image from 'chat-list/utils/image';
import { getLocalStore, setLocalStore } from "chat-list/local/local";
import { PYODIDE_URL, FONT_URL } from "chat-list/config/urls";

export const createXlsxFile = async (sheetName?: string) => {
    const sheetInfo = await sheetApi.getSheetInfo();
    if (!sheetInfo) return;

    let sheets = sheetInfo.sheets;
    if (sheetName && sheets.includes(sheetName)) {
        sheets = [sheetName];
    }

    // 同时获取值和公式
    const ps = sheets.map(async (name) => {
        const raw = await getValues(0, name, {
            range: 'all',
            includeFormulas: true,   // ← 开启公式获取
        });
        return { name, raw };
    });
    const sheetValues = await Promise.all(ps);

    const workbook = XLSX.utils.book_new();

    sheetValues.forEach(({ name, raw }) => {
        const data: string[][] = raw;

        if (!Array.isArray(data) || data.length === 0) {
            // 空表也要追加，保证 sheet 存在
            XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([]), name);
            return;
        }

        // ── CellData 模式：手动构建 worksheet ──
        const cellData = data as string[][];
        const worksheet: XLSX.WorkSheet = {};

        let maxCol = 0;

        cellData.forEach((row, rowIdx) => {
            maxCol = Math.max(maxCol, row.length);
            row.forEach((cell, colIdx) => {
                // xlsx 地址：列从 0 开始，行从 1 开始
                const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
                const xlsxCell: XLSX.CellObject = buildCell(cell);
                worksheet[addr] = xlsxCell;
            });
        });

        // 必须设置 !ref，否则 xlsx 不知道范围
        worksheet['!ref'] = XLSX.utils.encode_range({
            s: { r: 0, c: 0 },
            e: { r: cellData.length - 1, c: maxCol - 1 },
        });

        XLSX.utils.book_append_sheet(workbook, worksheet, name);
    });

    const wboutArrayBuffer = XLSX.write(workbook, {
        bookType: 'xlsx',
        type: 'buffer',
    });
    return wboutArrayBuffer;
};

/**
 * 将一个 CellData 转为 xlsx CellObject
 * xlsx 公式单元格格式：{ t: 'n'|'s'|..., f: '=SUM(A1:A3)', v: <计算结果缓存> }
 * v 是可选的缓存值，Excel 打开时若没有 v 会自动重算
 */
function buildCell(raw: unknown): XLSX.CellObject {
    // eq:=SUM(A1:A3) → f: "SUM(A1:A3)"（xlsx 不需要 =）
    if (typeof raw === 'string' && raw.startsWith('eq:=')) {
        return { t: 'n', f: raw.slice(4) };
    }
    if (raw === null || raw === undefined || raw === '') return { t: 'z', v: '' };
    if (typeof raw === 'boolean') return { t: 'b', v: raw };
    if (typeof raw === 'number') return { t: 'n', v: raw };
    return { t: 's', v: raw as string };
}

export const readXlsxFileToJson = async (path: string): Promise<{ name: string, data: any[][] }[]> => {
    const pyodide = await initEnv();

    const modifiedFileData = pyodide.FS.readFile(path, { encoding: "binary" });
    const workbook = XLSX.read(modifiedFileData, { type: "array" });
    // 遍历 workbook.SheetNames，获取二维数组数据 
    const results: { name: string, data: any[][] }[] = [];
    for (let i = 0; i < workbook.SheetNames.length; i++) {
        const name = workbook.SheetNames[i];
        const worksheet = workbook.Sheets[name];

        // 获取工作表的范围
        const range = XLSX.utils.decode_range(worksheet['!ref']);
        // 定义范围以包括数据之前和左面的空白单元格
        const newRange = {
            s: { r: 0, c: 0 },
            e: range.e
        };
        // 更新工作表的范围
        worksheet['!ref'] = XLSX.utils.encode_range(newRange);
        const jsonData: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: true, defval: null });

        results.push({
            name,
            data: jsonData
        });
    }

    return results;
};

export const readCsvFileToJson = async (path: string): Promise<{ name: string, data: any[][] }[]> => {
    const pyodide = await initEnv();
    const modifiedFileData = pyodide.FS.readFile(path, { encoding: "binary" });
    const arrayBuffer = new Uint8Array(modifiedFileData).buffer;
    const workbook = XLSX.read(arrayBuffer, { type: "array" });
    // 遍历 workbook.SheetNames，获取二维数组数据 
    const results: { name: string, data: any[][] }[] = [];
    for (let i = 0; i < workbook.SheetNames.length; i++) {
        const name = workbook.SheetNames[i];
        const worksheet = workbook.Sheets[name];
        const jsonData: string[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        results.push({
            name,
            data: jsonData
        });
    }

    return results;
};

export async function getPngBase64(fileArrayBuffer: Buffer) {
    const fileBlob = new Blob([new Uint8Array(fileArrayBuffer)], { type: 'image/png' });
    const fileReader = new FileReader();
    return new Promise((resolve, reject) => {
        fileReader.onload = function (event: ProgressEvent<FileReader>) {
            resolve(event.target.result.split(',')[1]);
        };
        fileReader.onerror = function (error) {
            reject(error);
        };
        fileReader.readAsDataURL(fileBlob);
    });
}

export const readFileToBase64Image = async (path: string) => {
    const pyodide = await initEnv();
    const fileArrayBuffer = await pyodide.FS.readFile(path);
    const base64 = await getPngBase64(fileArrayBuffer);
    const ext = path.split('.').pop();
    const base64Image = `data:image/${ext};base64,${base64}`;
    return base64Image;
};

export const readFileToText = async (path: string) => {
    const pyodide = await initEnv();
    const modifiedFileData = pyodide.FS.readFile(path, { encoding: "binary" });
    const text = new TextDecoder("utf-8").decode(modifiedFileData);
    return text;
};

export const getPackages = (): string[] => {
    const pkgs = getLocalStore('python_packages');
    return pkgs || ['pandas', 'matplotlib', 'numpy', 'openpyxl', 'seaborn', 'tabulate'];
};

export const addPackages = (packages: string[] = []) => {
    const existingPackages = new Set(getPackages());
    const uniqueNewPackages = packages.filter((packageItem) => !existingPackages.has(packageItem));
    const mergedPackages = [...existingPackages, ...uniqueNewPackages];
    setLocalStore('python_packages', mergedPackages);
};

export const initEnv = memoize<(packages?: string[]) => Promise<PyodideInterface>>(async (packages: string[] = []): Promise<PyodideInterface> => {
    console.log('Initializing Python environment, please wait for a moment...');
    await loadScript(PYODIDE_URL);
    const pyodide = await loadPyodide();
    await pyodide.loadPackage("micropip");
    const micropip = pyodide.pyimport("micropip");
    const pkgs = getPackages();
    if (packages.length > 0) {
        pkgs.push(...packages);
    }
    await micropip.install(pkgs);
    console.log('Initializing Python environment ends.');
    return pyodide;
});

export const pipInstall = async (packages: string[] = []) => {
    if (!packages || packages.length <= 0) {
        return;
    }
    const env = await initEnv();
    await env.loadPackage("micropip");
    const micropip = env.pyimport("micropip");
    await micropip.install(packages);
    addPackages(packages);
    return env;
};

export async function checkDirectoryExists(directoryPath: string) {
    try {
        const pyodide = await initEnv();
        const stats = await pyodide.FS.stat(directoryPath);
        return pyodide.FS.isDir(stats.mode);
    } catch (error) {
        // 如果发生错误，则说明文件夹不存在
        return false;
    }
}

export async function checkFileExists(directoryPath: string) {
    try {
        const pyodide = await initEnv();
        const stats = await pyodide.FS.stat(directoryPath);
        return pyodide.FS.isFile(stats.mode);
    } catch (error) {
        // 如果发生错误，则说明文件夹不存在
        return false;
    }
}

export async function emptyDirectory(folder: string, fs: any) {
    try {
        const contents = fs.readdir(folder);
        for (let i = 0; i < contents.length; i++) {
            const dir = contents[i];
            if (dir !== "." && dir !== "..") {
                const itemPath = `${folder}/${dir}`;
                console.log(itemPath);
                const exist = await checkDirectoryExists(itemPath);
                if (exist) {
                    await emptyDirectory(itemPath, fs); // 递归删除子目录
                    fs.rmdir(itemPath); // 删除空子目录
                } else {
                    fs.unlink(itemPath); // 删除文件
                }
            }

        }
    } catch (e) {
        console.log(e);
    }
}

export const clearFolder = async (folder: string) => {
    const env = await initEnv();
    // 使用 pyodide 初始化 input 文件夹，判断文件夹是否存在，如果存在，先删除，再创建,使用pyodide的FS API
    const fs = env.FS;
    await emptyDirectory(folder, fs);
};

export const removeFile = async (filePath: string) => {
    const env = await initEnv();
    // 使用 pyodide 初始化 input 文件夹，判断文件夹是否存在，如果存在，先删除，再创建,使用pyodide的FS API
    const fs = env.FS;
    fs.unlink(filePath); // 删除文件
};

function s2ab(s: string) {
    const buf = new ArrayBuffer(s.length);
    const view = new Uint8Array(buf);
    for (let i = 0; i < s.length; i++) {
        view[i] = s.charCodeAt(i) & 0xFF;
    }
    return buf;
}

export const downloadFile = async (filePath: string) => {
    const pyodide = await initEnv();
    const fileData = pyodide.FS.readFile(filePath, { encoding: 'binary' });
    let mimeType;
    if (filePath.endsWith('.xlsx')) {
        mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    } else if (filePath.endsWith('.txt') || filePath.endsWith('.md')) {
        mimeType = 'plain/text';
    } else if (filePath.endsWith('.png')) {
        mimeType = 'image/png';
    } else if (filePath.endsWith('.jpeg') || filePath.endsWith('.jpg')) {
        mimeType = 'image/jpeg';
    } else if (filePath.endsWith('.pptx')) {
        mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    } else if (filePath.endsWith('.docx')) {
        mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    } else {
        throw new Error('Unsupported file format');
    }

    const blob = new Blob([fileData], { type: mimeType });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const filename = filePath.split('/').pop(); // 获取文件名
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

};

export const prepareFolder = async (folders: string[], clear = true) => {
    const env = await initEnv();
    // 使用 pyodide 初始化 input 文件夹，判断文件夹是否存在，如果存在，先删除，再创建,使用pyodide的FS API

    const fs = env.FS;
    for (let i = 0; i < folders.length; i++) {
        const folder = folders[i];
        const exist = await checkDirectoryExists(folder);
        if (exist) {
            if (clear) {
                await emptyDirectory(folder, fs);
                // fs.rmdir(folder);
            }
        } else {
            fs.mkdir(folder);
        }
    }
    return env;
};

export const writeFile = async (path: string, dataArrayBuffer: ArrayBuffer) => {
    if (!dataArrayBuffer) {
        return;
    }
    const pyodide = await initEnv();
    pyodide.FS.writeFile(path, dataArrayBuffer, { encoding: "binary" });

};

export const listFiles = async (directoryPath: string): Promise<string[]> => {
    const pyodide = await initEnv();
    const fileNames = [];
    const exist = await checkDirectoryExists(directoryPath);
    if (!exist) {
        return [];
    }
    const dirs = await pyodide.FS.readdir(directoryPath);
    for (let i = 0; i < dirs.length; i++) {
        const dir = dirs[i];
        if (dir !== "." && dir !== "..") {
            const filePath = pyodide.PATH.join(directoryPath, dir);
            const mode = pyodide.FS.lookupPath(filePath);
            if (!pyodide.FS.isDir(mode)) {
                // 如果是文件，则将文件路径添加到列表中
                fileNames.push(filePath);
            }
        }
    }
    return fileNames;
};

export const runFunction = async (code: string, functionName = 'main', args: any[] = []) => {
    const pyodide = await initEnv();
    let stdout = '';
    const captureStdout = (s) => {
        stdout += s + '\n';
        // console.log(s);
    };

    // Set Pyodide's stdout and stderr
    pyodide.setStdout({
        batched: (lines) => {
            if (typeof lines === 'string') {
                captureStdout(lines);
            } else if (Array.isArray(lines)) {
                (lines as string[]).forEach(captureStdout);
            }
        }
    });
    // pyodide.setStderr({
    //     batched: (lines) => {
    //         if (typeof lines === 'string') {
    //             captureStdout(lines)
    //         } else if (Array.isArray(lines)) {
    //             (lines as string[]).forEach(captureStdout);
    //         }
    //     }
    // });
    const res = pyodide.runPython(code);
    const func = pyodide.globals.get(functionName);
    // Execute the function if it exists
    let result;
    if (func) {
        result = args ? func(...args) : func();
    } else {
        result = res || '';
    }
    return truncateStdout(stdout) + '\n\n' + (result || '');
};

export const runFunctionWithLog = async (code: string, functionName = 'main', args: any[] = []) => {
    const pyodide = await initEnv();
    // Create a function to capture stdout
    let stdout = '';
    const captureStdout = (s) => {
        stdout += s + '\n';
        // console.log(s);
    };

    // Set Pyodide's stdout and stderr
    pyodide.setStdout({
        batched: (lines) => {
            if (typeof lines === 'string') {
                captureStdout(lines);
            } else if (Array.isArray(lines)) {
                (lines as string[]).forEach(captureStdout);
            }
        }
    });
    pyodide.setStderr({
        batched: (lines) => {
            if (typeof lines === 'string') {
                captureStdout(lines);
            } else if (Array.isArray(lines)) {
                (lines as string[]).forEach(captureStdout);
            }
        }
    });
    const res = pyodide.runPython(code);
    const func = pyodide.globals.get(functionName);
    // Execute the function if it exists
    let result;
    if (func) {
        result = args ? func(...args) : func();
    } else {
        result = res;
    }

    // Return both the function result and captured stdout
    return { result, stdout };
};

export const readFilesToData = async (folder: string, showFileContent = true): Promise<{
    type: string,
    name: string,
    path: string;
    data?: string | ({
        name: string;

        data: any[][];
    }[])
}[]> => {
    const files = await listFiles(folder);
    if (!files || files.length <= 0) {
        return [];
    }
    const results: { type: string, name: string, path: string; data: any }[] = [];
    // JavaScript 从文件系统中读取修改后的文件
    for (let i = 0; i < files.length; i++) {
        const path = files[i];
        const matchResult = /\/?([^/]+)(?=\.\w+$)/.exec(path);
        const fileName = matchResult ? matchResult[1] : path;
        const ext = path.split('.').pop();

        if (ext === 'xlsx') {
            let datas: any = [];
            if (showFileContent) {
                datas = await readXlsxFileToJson(path);
            }

            // const markTable = datas.map(({ data }) => {
            //     return `${arrayToMarkdownTable(data)}`
            // }).join('\n');
            results.push({
                type: ext,
                name: fileName || path,
                path,
                data: datas
            });
        }
        else if (ext === 'csv') {
            let datas: any = [];
            if (showFileContent) {
                datas = await readCsvFileToJson(path);
            }
            results.push({
                type: ext,
                name: fileName || path,
                path,
                data: datas
            });
        }
        else if (ext === 'png' || ext == 'jpeg') {
            // render image
            let base64Image: any = [];
            if (showFileContent) {
                base64Image = await readFileToBase64Image(path);
            }
            // const url = image.set(base64Image, 'python.chart')
            // const msg = `${fileName}\n![${fileName}](${url})`;
            results.push({
                type: ext,
                name: fileName || path,
                path,
                data: base64Image
            });
        } else if (ext === 'txt') {
            let text: any = [];
            if (showFileContent) {
                text = await readFileToText(path);
            }

            results.push({
                type: ext,
                name: fileName || path,
                path,
                data: text
            });
        } else if (ext === 'md') {
            let text: any = [];
            if (showFileContent) {
                text = await readFileToText(path);
            }

            results.push({
                type: ext,
                name: fileName || path,
                path,
                data: text
            });
        } else if (ext === 'pptx') {
            results.push({
                type: ext,
                name: fileName || path,
                path,
                data: ''
            });
        } else {
            results.push({
                type: ext,
                name: fileName || path,
                path,
                data: ''
            });
        }
    }
    return results;
};

export const convertFileToMark2 = (files: {
    type: string;
    name: string;
    path: string;
    data?: string | ({
        name: string;
        data: any[][];
    }[]);
}[]): { type: string, path: string, name: string, content: string, data?: { name: string; data: any[][] }[] }[] => {
    // const files: {
    //     type: string;
    //     name: string;
    //     data: string | ({
    //         name: string;
    //         data: any[][];
    //     }[]);
    // }[] = await readFilesToData(folder);
    const results = [];
    for (let i = 0; i < files.length; i++) {
        const { type, name, data, path } = files[i];
        if (type === 'xlsx' || type === 'xls') {
            const datas = data as { name: string; data: any[][]; }[];
            const content = datas.map(({ name, data }) => {
                return `**${name}**\n\n${arrayToMarkdownTable(data)}`;
            }).join('\n\n');
            results.push({
                type,
                path,
                name,
                data,
                content
            });
        }
        else if (type === 'csv') {
            const datas = data as { name: string; data: any[][]; }[];
            const markTable = datas.map(({ name, data }) => {
                return `**${name}**\n${arrayToMarkdownTable(data)}\n`;
            }).join('\n');
            results.push({
                type,
                path,
                name,
                data,
                content: markTable
            });
        }
        else if (type === 'png' || type == 'jpeg') {
            // render image
            const url = image.set(data as string, `python.chart/${name}`);
            const msg = `**${name}**\n![${name}](${url})`;
            results.push({
                type,
                path,
                name,
                content: msg
            });
        } else if (type === 'txt') {
            results.push({
                type,
                path,
                name,
                content: `\`\`\`plaintext\n${data}\n\`\`\`` as string
            });
        } else if (type === 'md') {
            results.push({
                type,
                path,
                name,
                content: data as string
            });
        } else {
            results.push({
                type,
                path,
                name,
                content: ''
            });
        }
    }
    return results;
};

// 修改返回类型，新增 modelContent 字段
export const convertFileToMark = async (files: {
    type: string;
    name: string;
    path: string;
    data?: string | ({ name: string; data: any[][] }[]);
}[]): Promise<{
    type: string;
    path: string;
    name: string;
    content: string;        // 给用户展示（完整）
    modelContent: string;   // 给模型返回（精简）✨ 新增
    data?: string | ({ name: string; data: any[][] }[]);
}[]> => {

    const results = [];
    for (let i = 0; i < files.length; i++) {
        const { type, name, data, path } = files[i];

        if (type === 'xlsx' || type === 'xls') {
            const datas = data as { name: string; data: any[][] }[];

            // ✨ 修改：分别生成给用户和给模型的内容
            const userContentParts: string[] = [];
            const modelContentParts: string[] = [];

            datas.forEach(({ name: sheetName, data: sheetData }) => {
                const { modelContent, userContent } = smartConvertSheet(sheetName, sheetData);
                userContentParts.push(userContent);
                modelContentParts.push(modelContent);
            });

            results.push({
                type,
                path,
                name,
                data,
                content: userContentParts.join('\n\n'),        // 给用户：完整
                modelContent: modelContentParts.join('\n\n'),  // 给模型：精简
            });
        }
        else if (type === 'csv') {
            const datas = data as { name: string; data: any[][] }[];

            const userContentParts: string[] = [];
            const modelContentParts: string[] = [];

            datas.forEach(({ name: sheetName, data: sheetData }) => {
                const { modelContent, userContent } = smartConvertSheet(sheetName, sheetData);
                userContentParts.push(userContent);
                modelContentParts.push(modelContent);
            });

            results.push({
                type,
                path,
                name,
                data,
                content: userContentParts.join('\n'),
                modelContent: modelContentParts.join('\n'),
            });
        }
        else if (type === 'png' || type === 'jpeg') {
            const url = await image.set(data as string, `python.chart/${name}`);
            const msg = `**${name}**\n![${name}](${url})`;
            results.push({
                type,
                path,
                name,
                content: msg,
                modelContent: `${msg} (image generated, displayed to user)`, // ✨ 图片不传给模型
            });
        }
        else if (type === 'txt') {
            const txtContent = `\`\`\`plaintext\n${data}\n\`\`\``;
            // txt 通常较短，模型和用户都看完整（超长时截断）
            const truncated = typeof data === 'string' && data.length > MAX_STDOUT_CHARS
                ? truncateStdout(data as string)
                : data as string;
            results.push({
                type,
                path,
                name,
                content: txtContent,
                modelContent: `\`\`\`plaintext\n${truncated}\n\`\`\``,
            });
        }
        else if (type === 'md') {
            const mdContent = data as string;
            const truncated = mdContent && mdContent.length > MAX_STDOUT_CHARS
                ? truncateStdout(mdContent)
                : mdContent;
            results.push({
                type,
                path,
                name,
                content: mdContent,
                modelContent: truncated,
            });
        }
        else {
            results.push({
                type,
                path,
                name,
                content: '',
                modelContent: '',
            });
        }
    }
    return results;
};

export async function updateFileToSheet(activeSheet: string, fileDatas: {
    type: string;
    name: string;
    data: string | ({ name: string; data: any[][]; }[]);
}[]) {
    for (let i = 0; i < fileDatas.length; i++) {
        const file = fileDatas[i];
        if (file.type === 'xlsx' || file.type == 'xls') {
            const sheets = (file.data as { name: string; data: any[][]; }[]);
            const sheet = sheets.find(p => p.name == activeSheet);
            if (sheet) {
                await sheetApi.setValues(sheet.data, activeSheet);
            } else {
                const values = sheets[0].data;
                await sheetApi.setValues(values);
            }
        } else if (file.type === 'png' || file.type == 'jpg' || file.type == 'jpeg') {
            await sheetApi.insertImage(file.data as string, 500, 350);
        }
    }
}


export const runScript = async (script: string) => {
    try {
        const pyodide = await initEnv();

        const result = await runFunction(script, 'main');
        // debugger;
        const fileNames = await listFiles('/output');

        if (!fileNames || fileNames.length <= 0) {
            return result;
        }
        let execResult = result;
        // JavaScript 从文件系统中读取修改后的文件
        for (let i = 0; i < fileNames.length; i++) {
            const path = fileNames[i];
            const matchResult = /\/?([^/]+)(?=\.\w+$)/.exec(path);
            const fileName = matchResult ? matchResult[1] : path;
            const ext = path.split('.').pop();

            if (ext === 'xlsx') {
                const datas = await readXlsxFileToJson(path);
                const markTable = datas.map(({ data }) => {
                    return `${arrayToMarkdownTable(data)}`;
                }).join('\n');

                execResult += `\n\n${result}\n${markTable}`;
            } else if (ext === 'png' || ext == 'jpeg') {
                // render image
                const base64Image = await readFileToBase64Image(path);
                const url = await image.set(base64Image);
                const msg = `${result}\n\n${fileName}\n![${fileName}](${url})`;

                execResult += `\n\n${msg}`;

            } else if (ext === 'txt') {
                const modifiedFileData = pyodide.FS.readFile(path, { encoding: "binary" });
                const text = new TextDecoder("utf-8").decode(modifiedFileData);
                execResult += `\n\n${result}\n\n\`\`\`plaintext\n${text}\n\`\`\``;
            } else if (ext === 'md') {
                const modifiedFileData = pyodide.FS.readFile(path, { encoding: "binary" });
                const text = new TextDecoder("utf-8").decode(modifiedFileData);
                execResult += `\n\n${result}\n\n${text}\n`;
            }
        }
        return execResult;
    } catch (e) {
        console.error(e);
        return `Script run failed, Exception:${e.message}`;
    }
};

export const readFileToBase64 = async (path: string, type = ''): Promise<string> => {
    const pyodide = await initEnv();

    const fileArrayBuffer = pyodide.FS.readFile(path, { encoding: 'binary' });

    const fileBlob = new Blob([new Uint8Array(fileArrayBuffer)], { type });

    const fileReader = new FileReader();
    return new Promise((resolve, reject) => {
        fileReader.onload = function (event: ProgressEvent<FileReader>) {
            resolve(event.target.result.split(',')[1]);
        };
        fileReader.onerror = function (error) {
            reject(error);
        };
        fileReader.readAsDataURL(fileBlob);
    });
};

export function extractPackageNames(command: string) {
    const regex = /^!?(\s*pip install (.+))/;
    const match = command.match(regex);
    if (match) {
        return match[2].split(/\s+/).filter(pkg => pkg.length > 0);
    }
    return [];
}

export async function prepareFont(language = 'en-US') {
    const fontMap: any = {
        ar: '/arabic/NotoNaskhArabic-VariableFont_wght.ttf',
        de: '/roboto/Roboto-Regular-14.ttf',
        "en-US": "/yahei/Microsoft-YaHei.ttf",
        es: '/roboto/Roboto-Regular-14.ttf',
        fr: '/roboto/Roboto-Regular-14.ttf',
        ja: '/jp/NotoSansJP-Regular.ttf',
        ko: '/ko/NanumGothic-Regular.ttf',
        vi: '/roboto/Roboto-Regular-14.ttf',
        'zh-CN': "/yahei/Microsoft-YaHei.ttf",
        'zh-TW': "/yahei/Microsoft-YaHei.ttf",
    };
    try {
        const font = fontMap[language] || '/yahei/Microsoft-YaHei.ttf';
        const fontUrl = `${FONT_URL}/font${font}`;//`font/yahei/${font}`;
        const data = await fetch(fontUrl)
            .then(response => response.arrayBuffer());
        const pyodide = await initEnv();
        // await prepareFolder(['/input'], false)
        await writeFile(`/language.ttf`, new Uint8Array(data));
        // 初始化 Matplotlib 字体设置
        pyodide.runPython(`
from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.font_manager import FontProperties

fpath = Path("/language.ttf")
font_prop = FontProperties(fname=str(fpath))

plt.rcParams['font.family'] = font_prop.get_name()
plt.rcParams['axes.unicode_minus'] = False

`
        );
    } catch (e) {
        console.error(e);
        return;
    }
    //     pyodide.runPython(`
    // from pathlib import Path
    // import matplotlib.pyplot as plt
    // from matplotlib.font_manager import FontProperties

    // fpath = Path("/language.ttf")
    // font_prop = FontProperties(fname=str(fpath))

    // # 绘制图表
    // plt.plot([1, 2, 3], [4, 5, 6])
    // plt.title('hello world', fontproperties=font_prop)
    // plt.xlabel('こんにちは、私はPythonの専門家です', fontproperties=font_prop)
    // plt.ylabel('うむ', fontproperties=font_prop)

    // # 保存图表到 Pyodide 虚拟文件系统中的目录
    // plt.savefig('/input/plot.png')
    //             `);
}

// ============================================================
// 新增：数据摘要工具函数
// ============================================================

const DISPLAY_THRESHOLDS = {
    FULL: 50,       // ≤50行：返回完整表格
    PREVIEW: 500,   // ≤500行：返回前20行 + 统计摘要
    // >500行：仅统计摘要
};

const MAX_PREVIEW_ROWS = 20;
const MAX_COLS = 15;
const MAX_STDOUT_CHARS = 3000;

/**
 * 新增：对单个数值列计算统计信息
 */
function calcColumnStats(col: string, values: number[]): string {
    if (values.length === 0) return `${col}: (text/empty)`;
    const sum = values.reduce((a, b) => a + b, 0);
    const avg = sum / values.length;
    const min = Math.min(...values);
    const max = Math.max(...values);
    return `${col}[min=${min}, max=${max}, avg=${avg.toFixed(2)}]`;
}

/**
 * 新增：生成二维数组的统计摘要（返回给模型）
 */
export function buildDataSummary(data: any[][]): string {
    if (!data || data.length === 0) return '(empty dataset)';
    const headers = data[0] as string[];
    const rows = data.slice(1);
    if (rows.length === 0) return `Headers: ${headers.join(', ')} — no data rows`;

    const colStats = headers.map((col, i) => {
        const numericValues = rows
            .map(r => parseFloat(r[i]))
            .filter(v => !isNaN(v) && isFinite(v));
        return calcColumnStats(String(col), numericValues);
    });

    return (
        `${rows.length} rows × ${headers.length} cols\n` +
        `Columns: ${colStats.join(' | ')}`
    );
}

/**
 * 新增：根据数据量智能决定返回内容
 * - 给模型看的是摘要，给用户展示的是完整数据（由 appendMsg 负责）
 */
export function smartConvertSheet(
    name: string,
    data: any[][]
): { modelContent: string; userContent: string } {
    const rows = data.length;

    // 列数截断处理
    const colTruncated = data.map(row =>
        row.length > MAX_COLS ? [...row.slice(0, MAX_COLS), `...(+${row.length - MAX_COLS} cols)`] : row
    );

    const fullTable = arrayToMarkdownTable(colTruncated);
    const summary = buildDataSummary(data);

    if (rows <= DISPLAY_THRESHOLDS.FULL) {
        // 小表：模型和用户都看完整表格
        const content = `**${name}**\n\n${fullTable}`;
        return { modelContent: content, userContent: content };
    } else if (rows <= DISPLAY_THRESHOLDS.PREVIEW) {
        // 中等表：用户看完整，模型看前N行 + 摘要
        const previewTable = arrayToMarkdownTable(colTruncated.slice(0, MAX_PREVIEW_ROWS + 1)); // +1 for header
        const modelContent =
            `**${name}** (${rows} rows, preview: first ${MAX_PREVIEW_ROWS})\n\n` +
            `${previewTable}\n\n📊 Summary: ${summary}`;
        const userContent = `**${name}**\n\n${fullTable}`;
        return { modelContent, userContent };
    } else {
        // 大表：用户看完整，模型只看摘要
        const previewTable = arrayToMarkdownTable(colTruncated.slice(0, MAX_PREVIEW_ROWS + 1));
        const modelContent =
            `**${name}** (${rows} rows — large dataset, showing summary only)\n\n` +
            `Preview (first ${MAX_PREVIEW_ROWS} rows):\n${previewTable}\n\n` +
            `📊 Summary: ${summary}`;
        const userContent = `**${name}**\n\n${fullTable}`;
        return { modelContent, userContent };
    }
}

/**
 * 新增：截断 stdout，避免超长日志撑爆上下文
 */
export function truncateStdout(stdout: string): string {
    if (!stdout || stdout.length <= MAX_STDOUT_CHARS) return stdout;
    const head = stdout.slice(0, MAX_STDOUT_CHARS * 0.7);
    const tail = stdout.slice(-MAX_STDOUT_CHARS * 0.3);
    return (
        head +
        `\n\n...[truncated ${stdout.length - MAX_STDOUT_CHARS} chars]...\n\n` +
        tail
    );
}