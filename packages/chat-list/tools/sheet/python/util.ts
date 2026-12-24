import { arrayToMarkdownTable, loadScript, memoize } from "chat-list/utils";
import { PyodideInterface } from 'pyodide';
import XLSX from 'xlsx';
import sheetApi from '@api/sheet';
import { getValues } from 'chat-list/service/sheet';
import image from 'chat-list/utils/image';
import { getLocalStore, setLocalStore } from "chat-list/local/local";
import { PYODIDE_URL, FONT_URL } from "chat-list/config/site";

export const createXlsxFile = async (sheetName?: string) => {
    const sheetInfo = await sheetApi.getSheetInfo();
    if (!sheetInfo) return;

    let sheets = sheetInfo.sheets;
    if (sheetName && sheets.includes(sheetName)) {
        sheets = [sheetName];
    }

    const ps = sheets.map(async (name) => {
        const raw = await getValues(0, name, {
            range: 'all',
            includeFormulas: true,
        });
        return { name, raw };
    });
    const sheetValues = await Promise.all(ps);

    const workbook = XLSX.utils.book_new();

    sheetValues.forEach(({ name, raw }) => {
        const data: string[][] = raw;

        if (!Array.isArray(data) || data.length === 0) {
            // Append empty sheet so the tab still exists in the workbook
            XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([]), name);
            return;
        }

        // Build worksheet manually from cell data
        const cellData = data as string[][];
        const worksheet: XLSX.WorkSheet = {};

        let maxCol = 0;

        cellData.forEach((row, rowIdx) => {
            maxCol = Math.max(maxCol, row.length);
            row.forEach((cell, colIdx) => {
                // xlsx address: columns 0-based, rows 1-based in encode_cell
                const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
                const xlsxCell: XLSX.CellObject = buildCell(cell);
                worksheet[addr] = xlsxCell;
            });
        });

        // !ref is required so xlsx knows the used range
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
 * Convert a cell value to an xlsx CellObject.
 * Formula cells: { t: 'n'|'s'|..., f: 'SUM(A1:A3)', v: <cached value> } (v optional).
 */
function buildCell(raw: unknown): XLSX.CellObject {
    // eq:=SUM(A1:A3) → f: "SUM(A1:A3)" (xlsx stores f without leading =)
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
    // Walk sheets and build 2D arrays
    const results: { name: string, data: any[][] }[] = [];
    for (let i = 0; i < workbook.SheetNames.length; i++) {
        const name = workbook.SheetNames[i];
        const worksheet = workbook.Sheets[name];

        const range = XLSX.utils.decode_range(worksheet['!ref']);
        // Walk cells to keep formulas as =FORMULA strings
        const jsonData: any[][] = [];
        for (let r = 0; r <= range.e.r; r++) {
            const row: any[] = [];
            for (let c = 0; c <= range.e.c; c++) {
                const addr = XLSX.utils.encode_cell({ r, c });
                const cell = worksheet[addr];
                if (!cell) {
                    row.push(null);
                } else if (cell.f) {
                    row.push(`=${cell.f}`);
                } else {
                    row.push(cell.v !== undefined ? cell.v : (cell.w || null));
                }
            }
            jsonData.push(row);
        }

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
    // Walk sheets and build 2D arrays 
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
        // Stat failed — treat as missing
        return false;
    }
}

export async function checkFileExists(directoryPath: string) {
    try {
        const pyodide = await initEnv();
        const stats = await pyodide.FS.stat(directoryPath);
        return pyodide.FS.isFile(stats.mode);
    } catch (error) {
        // Stat failed — treat as missing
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
                    await emptyDirectory(itemPath, fs);
                    fs.rmdir(itemPath);
                } else {
                    fs.unlink(itemPath);
                }
            }

        }
    } catch (e) {
        console.log(e);
    }
}

export const clearFolder = async (folder: string) => {
    const env = await initEnv();
    const fs = env.FS;
    await emptyDirectory(folder, fs);
};

export const removeFile = async (filePath: string) => {
    const env = await initEnv();
    const fs = env.FS;
    fs.unlink(filePath);
};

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
    const filename = filePath.split('/').pop();
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

};

export const prepareFolder = async (folders: string[], clear = true) => {
    const env = await initEnv();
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
                // Collect file paths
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
    // Read modified files from the Pyodide FS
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

// convertFileToMark returns separate user-facing and model-facing content
export const convertFileToMark = async (files: {
    type: string;
    name: string;
    path: string;
    data?: string | ({ name: string; data: any[][] }[]);
}[]): Promise<{
    type: string;
    path: string;
    name: string;
    content: string;        // full content for the user UI
    modelContent: string;   // condensed content for the model
    data?: string | ({ name: string; data: any[][] }[]);
}[]> => {

    const results = [];
    for (let i = 0; i < files.length; i++) {
        const { type, name, data, path } = files[i];

        if (type === 'xlsx' || type === 'xls') {
            const datas = data as { name: string; data: any[][] }[];

            // Build separate user vs model payloads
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
                content: userContentParts.join('\n\n'),
                modelContent: modelContentParts.join('\n\n'),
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
            const url = await image.set(data as string);
            console.log('image url', url);
            const msg = `**${name}**\n![${name}](${url})`;
            results.push({
                type,
                path,
                name,
                content: msg,
                modelContent: `${msg}\n> Use this exact URL when referencing the image — do NOT fabricate or guess.`,
            });
        }
        else if (type === 'txt') {
            const txtContent = `\`\`\`plaintext\n${data}\n\`\`\``;
            // txt is usually short; truncate when very long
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
        // Read modified files from the Pyodide FS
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
        // Matplotlib font setup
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

    // # Example plot
    // plt.plot([1, 2, 3], [4, 5, 6])
    // plt.title('hello world', fontproperties=font_prop)
    // plt.xlabel('こんにちは、私はPythonの専門家です', fontproperties=font_prop)
    // plt.ylabel('うむ', fontproperties=font_prop)

    // # Save chart under Pyodide virtual FS
    // plt.savefig('/input/plot.png')
    //             `);
}

// ============================================================
// Data summary helpers for large sheet outputs
// ============================================================

const DISPLAY_THRESHOLDS = {
    FULL: 50,       // full table up to this many rows
    PREVIEW: 500,   // preview first N rows + stats up to this many rows
    // above PREVIEW: summary only for the model
};

const MAX_PREVIEW_ROWS = 20;
const MAX_COLS = 15;
const MAX_STDOUT_CHARS = 3000;

/** Column stats for numeric values. */
function calcColumnStats(col: string, values: number[]): string {
    if (values.length === 0) return `${col}: (text/empty)`;
    const sum = values.reduce((a, b) => a + b, 0);
    const avg = sum / values.length;
    const min = Math.min(...values);
    const max = Math.max(...values);
    return `${col}[min=${min}, max=${max}, avg=${avg.toFixed(2)}]`;
}

/** Build a text summary of a 2D table for the model. */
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
 * Choose user vs model payload by row count (appendMsg shows full data to the user).
 */
export function smartConvertSheet(
    name: string,
    data: any[][]
): { modelContent: string; userContent: string } {
    const rows = data.length;

    // Truncate wide tables
    const colTruncated = data.map(row =>
        row.length > MAX_COLS ? [...row.slice(0, MAX_COLS), `...(+${row.length - MAX_COLS} cols)`] : row
    );

    const fullTable = arrayToMarkdownTable(colTruncated);
    const summary = buildDataSummary(data);

    if (rows <= DISPLAY_THRESHOLDS.FULL) {
        // Small table: full markdown for both
        const content = `**${name}**\n\n${fullTable}`;
        return { modelContent: content, userContent: content };
    } else if (rows <= DISPLAY_THRESHOLDS.PREVIEW) {
        // Medium table: full for user, preview + summary for model
        const previewTable = arrayToMarkdownTable(colTruncated.slice(0, MAX_PREVIEW_ROWS + 1)); // +1 for header
        const modelContent =
            `**${name}** (${rows} rows, preview: first ${MAX_PREVIEW_ROWS})\n\n` +
            `${previewTable}\n\n📊 Summary: ${summary}`;
        const userContent = `**${name}**\n\n${fullTable}`;
        return { modelContent, userContent };
    } else {
        // Large table: full for user, summary for model
        const previewTable = arrayToMarkdownTable(colTruncated.slice(0, MAX_PREVIEW_ROWS + 1));
        const modelContent =
            `**${name}** (${rows} rows — large dataset, showing summary only)\n\n` +
            `Preview (first ${MAX_PREVIEW_ROWS} rows):\n${previewTable}\n\n` +
            `📊 Summary: ${summary}`;
        const userContent = `**${name}**\n\n${fullTable}`;
        return { modelContent, userContent };
    }
}

/** Truncate stdout to avoid blowing the model context. */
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