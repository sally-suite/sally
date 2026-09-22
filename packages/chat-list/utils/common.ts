import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { Platform } from 'chat-list/types/plugin';
import { marked } from 'marked';

export const template = (template: string, data: any) => {
    return template.replace(/\{\{(.*?)\}\}/g, (_, key) => data[key.trim()] || '');
}

const PARAGRAPH_ID_REGEX = /^\[§[^\]]+\]\s*/gm;

/**
 * Strips paragraph identifiers like [§54|P] from the start of lines.
 * @param text 
 * @returns 
 */
export const sanitizeText = (text: string) => {
    if (!text) return text;
    return text.replace(PARAGRAPH_ID_REGEX, '');
};

export const extractCodeFromMd = (inputText: string) => {
    if (!inputText) {
        return '';
    }
    if (!inputText.includes('```')) {
        return inputText;
    }
    // Regular expression to extract code block, even if it doesn't have an ending ```
    const regex = /```.*\n*([\s\S]*?)(```|$)/;
    const match = regex.exec(inputText);

    if (match && match[1]) {
        const exp = match[1];
        return exp;
    }

    return '';
};


export const extractJsonDataFromMd = (inputText: string) => {
    try {
        const jsonText = inputText;
        const result = JSON.parse(jsonText);
        return result;
    } catch (err) {
        const renderer = new marked.Renderer();
        const codeBlocks: any[] = [];
        //@ts-ignore
        renderer.code = ({ text, lang }) => {
            if (lang?.trim() === "json") {
                codeBlocks.push(text);
            }
            return "";
        };

        marked(inputText, { renderer });

        let jsonData;
        if (codeBlocks.length > 0) {
            jsonData = codeBlocks[0];
        } else {
            const regex = /```(?:json)?\s*([\s\S]+?)\s*```/;
            const match = regex.exec(inputText);
            if (match && match[1]) {
                jsonData = match[1];
            }
        }

        try {
            const jsonObject = JSON.parse(jsonData);
            return jsonObject;
        } catch (error) {
            console.error("Error parsing JSON:", error);
            return {};
        }
    }
};


export const extractToolJsonDataFromMd = (inputText: string) => {
    try {
        // Try to parse <function_calls> format first
        const functionCallsRegex = /<function_calls>\s*([\s\S]*?)\s*<\/function_calls>/g;
        let match;
        const matches: string[] = [];

        while ((match = functionCallsRegex.exec(inputText)) !== null) {
            matches.push(match[1].trim());
        }

        if (matches.length > 0) {
            const jsonData = matches[0];
            const parsed = JSON.parse(jsonData);
            return Array.isArray(parsed) ? parsed : [parsed];
        }

        // 方法1：优先使用marked解析器，它能正确处理嵌套的```
        const renderer = new marked.Renderer();
        const codeBlocks: string[] = [];
        //@ts-ignore
        renderer.code = ({ text, lang }) => {
            if (lang?.trim() === "action") {
                codeBlocks.push(text);
            }
            return "";
        };

        marked(inputText, { renderer });
        if (codeBlocks.length > 0) {
            const jsonData = codeBlocks[0];
            return JSON.parse(jsonData);
        }

        // 方法3：如果没有action块，尝试解析整个文本为JSON
        return JSON.parse(inputText);

    } catch (err) {
        // 方法4：最后的备用方案 - 使用更复杂的正则表达式
        try {
            // 查找所有可能的action块
            const regex = /```action\s*\n?([\s\S]*?)\n?```(?!\s*```)/g;
            let match;
            const matches: string[] = [];

            while ((match = regex.exec(inputText)) !== null) {
                matches.push(match[1].trim());
            }

            if (matches.length > 0) {
                const jsonData = matches[0]; // 取第一个匹配
                console.log("Found action block via regex fallback:", jsonData);
                return JSON.parse(jsonData);
            }

        } catch (regexError) {
            console.error("Regex fallback failed:", regexError);
        }

        console.error("All parsing methods failed:", err);
        return null;
    }
};


export const extractJsFunctionFromMd = (inputText: string) => {
    // Regular expression to extract JSON data
    const regex = /```.*\n([\s\S]+?)```/;
    const match = regex.exec(inputText);

    if (match && match[1]) {
        const jsCode = match[1];
        try {
            const fun = eval(`(function() {${jsCode}; \n return handleSheetData;})`);
            return fun();
        } catch (err) {
            console.error("Error parsing JS:", err);
        }
    }

    return () => {
        throw new Error("No JS code found in the message");
    };
};


export const absolute = (url: string) => {
    return `${SHEET_CHAT_SITE}${url}`;
};

export const sleep = (ms?: number) => {
    return new Promise((resolve) => setTimeout(resolve, ms || 500));
};

export const uuid = () => {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
};

export const isCtrlPlus = (e: any, key: string) => {
    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    return (
        (isMac && e.metaKey && !e.ctrlKey && !e.altKey && e.key === key) ||
        (!isMac && e.ctrlKey && !e.metaKey && !e.altKey && e.key === key)
    );
};

export const isProd = () => {
    return process.env.NODE_ENV === 'production';
};

export const memoize = <T extends (...args: any[]) => any>(func: T) => {
    const cache = new Map<string, ReturnType<T>>();

    return function (...args: Parameters<T>): ReturnType<T> {
        const key = JSON.stringify(args);

        if (cache.has(key)) {
            return cache.get(key)!;
        } else {
            const result = func(...args);
            cache.set(key, result);
            return result;
        }
    };
};

/**
 * cache function result in time
 * @param fn 
 * @param time 
 * @returns 
 */
export const cacheInTime = (fn: (...arg: any[]) => void, time: number) => {
    const lastResult: { time: number, result: any } = {
        time: 0,
        result: null
    };
    return function (...args: any[]) {
        // 加入对时间的判断
        if (Date.now() - lastResult.time < time) {
            return lastResult.result;
        }
        lastResult.time = Date.now();
        lastResult.result = fn(...args);
        return lastResult.result;
    };
};




/**
 *  throttle function
 * @param fn 
 * @param delay 
 * @returns 
 */
export function throttle(fn: (...arg: any) => void, delay = 300) {
    let ready = true;

    return (...args: any) => {
        if (!ready) {
            return;
        }

        ready = false;
        fn(...args);

        setTimeout(() => {
            ready = true;
        }, delay);
    };
}


export const debounce = (func: any, wait = 300) => {
    let timeout: any;
    return function (...args: any[]) {
        if (timeout) {
            clearTimeout(timeout);
        }
        timeout = setTimeout(() => {
            func.apply(this, args);
        }, wait);
    };
};

export const blobToDataURL = async (blob: Blob): Promise<string> => {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = function () {
            resolve(reader.result as string);
        };
        reader.readAsDataURL(blob);
    });
};


export const blobToBase64 = async (blob: Blob): Promise<string> => {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = function () {
            const base64 = (reader.result as string).split(',')[1];
            resolve(base64);
        };
        reader.onerror = function () {
            console.error('Error reading blob as base64');
        };
        reader.readAsDataURL(blob);
    });
};

export const blobToArrayBuffer = async (blob: Blob): Promise<ArrayBuffer> => {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = function (e) {
            const result = e.target.result as ArrayBuffer;
            resolve(result);
        };
        reader.readAsArrayBuffer(blob);
    });
};

export const blobToBase64Image = async (file: Blob) => {
    const base64 = await blobToBase64(file);
    return `data:${file.type || 'image/png'};base64,${base64}`;
};

function getMimeType(base64Url: string) {
    if (base64Url.startsWith('http')) {
        // 使用正则表达式获取http url的后缀名，？号之前部分的后缀名
        const url = base64Url.split('?')[0];
        // 使用正则表达式提取url的后缀名
        const matchs = /\.[a-zA-Z0-9]+/g.exec(url);
        if (matchs && matchs.length > 0) {
            return `image/${matchs[0].substring(1)}`;
        }

        return 'image/png';
    }
    const matches = base64Url.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-+.]+);base64,/);
    if (matches && matches.length > 1) {
        return matches[1];
    }
    return null;
}

export function base64ToBlob(base64: string, mimeType: string) {
    // 直接将 Base64 字符串解码为二进制数据
    const byteString = atob(base64);

    // 创建一个 `Uint8Array` 来存储解码后的二进制数据
    const byteArray = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
        byteArray[i] = byteString.charCodeAt(i);
    }

    // 将 `Uint8Array` 转换为 `Blob` 对象
    return new Blob([byteArray], { type: mimeType });
}

export async function base64ToFile(base64Url: string, fileName: string, mime?: string) {
    let mimeType;
    if (!mime) {
        mimeType = getMimeType(base64Url);
        if (!mimeType) {
            console.error('无法解析MIME类型');
            return null;
        }
    } else {
        mimeType = mime;
    }
    //判断是否为图片base64 data url,然后 提取base64字符串中的数据部分
    let base64 = base64Url;
    if (base64Url.startsWith('data:')) {
        base64 = base64Url.split(',')[1];
    }

    const blob = base64ToBlob(base64, mimeType);

    return new File([blob], fileName, { type: mimeType });
}

export const base64ToBuffer = (base64: string): Uint8Array => {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const buffer = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        buffer[i] = binaryString.charCodeAt(i);
    }
    return buffer;
}

export const platform = (): Platform => {

    // @ts-ignore
    if (typeof window?.google?.script !== 'undefined') {
        return 'google';
    }
    // @ts-ignore
    if (typeof window.Office !== 'undefined') {
        return 'office';
    }
    // @ts-ignore
    if (typeof window.Asc !== 'undefined') {
        return 'only';
    }
    // @ts-ignore
    if (typeof window.chrome?.storage !== 'undefined') {
        return 'chrome';
    }

    // @ts-ignore
    if (typeof window.wps !== 'undefined' || typeof window.Application !== 'undefined') {
        return 'wps';
    }

    try {
        const hasExcelOfficeHost = !!(window as any)?.chrome?.webview?.hostObjects?.sync?.excel;
        if (hasExcelOfficeHost) {
            return 'office';
        }
        const hasOutlookOfficeHost = !!(window as any)?.chrome?.webview?.hostObjects?.sync?.outlook;
        if (hasOutlookOfficeHost) {
            return 'office';
        }
        const hasWordOfficeHost = !!(window as any)?.chrome?.webview?.hostObjects?.sync?.word;
        if (hasWordOfficeHost) {
            return 'office';
        }
    } catch (e) {
        // 如果访问属性时出错，说明不是 office 环境
        console.log('Office host check failed:', e);
    }

    return 'other';
};


export const copyTextByCommand = (type: 'text' | 'html', content: string) => {
    const handleCopy = (e: ClipboardEvent) => {
        e.preventDefault();
        if (type === 'html') {
            e.clipboardData?.setData('text/html', content);
            e.clipboardData?.setData('text/plain', htmlToText(content));
        } else {
            e.clipboardData?.setData('text/plain', content);
        }
    };

    document.addEventListener('copy', handleCopy);

    const textarea = document.createElement('textarea');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.setAttribute('readonly', '');
    textarea.value = ' ';
    document.body.appendChild(textarea);
    textarea.select();

    let success = false;
    try {
        success = document.execCommand('copy');
        if (!success) {
            console.warn('document.execCommand("copy") returned false');
        }
    } catch (err) {
        console.error('execCommand copy failed', err);
    } finally {
        document.body.removeChild(textarea);
        document.removeEventListener('copy', handleCopy);
    }
    return success;
};

export const copyByClipboard = async (content: string, html?: string) => {
    try {
        if (html) {
            const htmlBlob = new Blob([html], {
                type: 'text/html',
            });
            const textBlob = new Blob([content], {
                type: 'text/plain',
            });
            await navigator.clipboard.write([
                new ClipboardItem({
                    [htmlBlob.type]: htmlBlob,
                    [textBlob.type]: textBlob,
                }),
            ]);
        } else {
            const textBlob = new Blob([content], {
                type: 'text/plain',
            });
            await navigator.clipboard.write([
                new ClipboardItem({
                    [textBlob.type]: textBlob,
                }),
            ]);
        }
    } catch (e) {
        copyTextByCommand(html ? 'html' : 'text', html || content);
    }
};

export function extractMentions(text: string) {
    const mentionRegex = /@([^\s]+)/g;
    const mentions = [];
    let match;

    while ((match = mentionRegex.exec(text)) !== null) {
        mentions.push(match[1].toLowerCase());
    }
    return mentions;
}

export function removeMentions(text: string) {
    // 使用正则表达式将文本中的所有@提及替换为空字符串
    const mentionRegex = /@([^\s]+)/g;
    const textWithoutMentions = text.replace(mentionRegex, '');
    return textWithoutMentions.trim();
}

export const extractCommand = (text: string) => {
    const commandRegex = /^[/@]([^\s]+)/;
    const match = text.match(commandRegex);
    if (match) {
        return match[1];
    }
    return '';

};

export function existMentions(text: string) {
    const mentionRegex = /^@([^\s]+)/g;
    return mentionRegex.test(text);
}

export function arrayToMarkdownTable(dataArray: (string | number)[][], showHeader = true) {
    if (!Array.isArray(dataArray) || dataArray.length === 0 || !Array.isArray(dataArray[0])) {
        return 'Invalid input. Please provide a non-empty 2D array.';
    }

    // // 构建表头
    // const headers = dataArray[0].map(header => header.toString());
    // const headerRow = `| ${headers.join(' | ')} |`;

    // // 构建分隔线
    // const separatorRow = `|${Array.from({ length: headers.length }, () => ' --- ').join('|')}|`;

    // // 构建数据行
    // const dataRows = dataArray.slice(1).map(row => `| ${row.map(item => item.toString()).join(' | ')} |`);

    // // 拼接成Markdown表格
    // const markdownTable = [headerRow, separatorRow, ...dataRows].join('\n');

    // return markdownTable;
    const headers = dataArray[0];
    const headerRow = showHeader ? '| ' + headers.map(header => header?.toString() || "").join(' | ') + ' |' : '| ' + headers.map(header => " ").join(' | ') + ' |';
    const separatorRow = '| ' + Array.from({ length: headers?.length }, () => ' --- ').join(' | ') + ' |';
    const dataRows = dataArray.slice(1).map(row => '| ' + row.map(item => item?.toString() || "").join(' | ') + ' |');
    const markdownTable = [headerRow, separatorRow, ...dataRows];
    return markdownTable.join('\n');
}

export function objectToHorizontalArray(obj: any) {
    // 初始化一个空数组，用于存储转换后的二维数组
    const resultArray: any = [];

    // 将对象的所有属性名作为第一行添加到结果数组中
    resultArray.push(Object.keys(obj));

    // 将对象的所有属性值作为第二行添加到结果数组中
    resultArray.push(Object.values(obj));

    return resultArray;
}

export function isTwoDimensionalArray(value: string[][]) {
    return Array.isArray(value) && value.length > 0 && Array.isArray(value[0]);
}

export function capitalizeFirstLetter(str: string) {
    // 确保输入不为空
    if (!str) {
        return str;
    }

    // 将首字母转换为大写，然后与剩余部分拼接
    return str.charAt(0).toUpperCase() + str.slice(1);
}

// IE 不支持 toggle 第二个参数
export function toggleClass(className: string, flag: boolean, el: HTMLElement = document.body) {
    el.classList[flag ? 'add' : 'remove'](className);
}

export function snakeToWords(snakeCase: string, capitalizeAll: boolean = true) {
    // 将下划线替换为空格
    let words = snakeCase.replace(/(_|-)/g, ' ');

    if (capitalizeAll) {
        // 将每个单词的首字母大写
        words = words.replace(/\b\w/g, match => match.toUpperCase());
    } else {
        // 只将首个单词的首字母大写
        words = words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
    }

    return words;
}

type Locale =
    | 'en-US' | 'zh-CN' | 'ja' | 'ko' | 'ar'
    | 'ru' | 'es' | 'fr' | 'vi' | 'de';

const abbreviations: Record<string, { value: number; symbol: string }[]> = {
    "en-US": [
        { value: 1e12, symbol: 'T' },
        { value: 1e9, symbol: 'B' },
        { value: 1e6, symbol: 'M' },
        { value: 1e3, symbol: 'K' },
    ],
    'zh-CN': [
        { value: 1e12, symbol: '万亿' },
        { value: 1e8, symbol: '亿' },
        { value: 1e4, symbol: '万' },
    ],
    'zh-TW': [
        { value: 1e12, symbol: '万亿' },
        { value: 1e8, symbol: '亿' },
        { value: 1e4, symbol: '万' },
    ],
    ja: [
        { value: 1e12, symbol: '兆' },
        { value: 1e8, symbol: '億' },
        { value: 1e4, symbol: '万' },
    ],
    ko: [
        { value: 1e12, symbol: '조' },
        { value: 1e8, symbol: '억' },
        { value: 1e4, symbol: '만' },
    ],
    ar: [
        { value: 1e12, symbol: 'تريليون' },
        { value: 1e9, symbol: 'مليار' },
        { value: 1e6, symbol: 'مليون' },
        { value: 1e3, symbol: 'ألف' },
    ],
    ru: [
        { value: 1e12, symbol: 'трлн' },
        { value: 1e9, symbol: 'млрд' },
        { value: 1e6, symbol: 'млн' },
        { value: 1e3, symbol: 'тыс.' },
    ],
    es: [
        { value: 1e12, symbol: 'B' },
        { value: 1e9, symbol: 'MM' },
        { value: 1e6, symbol: 'M' },
        { value: 1e3, symbol: 'K' },
    ],
    fr: [
        { value: 1e12, symbol: 'Bn' },
        { value: 1e9, symbol: 'Md' },
        { value: 1e6, symbol: 'M' },
        { value: 1e3, symbol: 'k' },
    ],
    vi: [
        { value: 1e12, symbol: 'Nghìn tỷ' },
        { value: 1e9, symbol: 'T' },
        { value: 1e6, symbol: 'Tr' },
        { value: 1e3, symbol: 'N' },
    ],
    de: [
        { value: 1e12, symbol: 'Bio.' },
        { value: 1e9, symbol: 'Mrd.' },
        { value: 1e6, symbol: 'Mio.' },
        { value: 1e3, symbol: 'Tsd.' },
    ],
};

export function formatNumber(number: number, locale = 'en-US') {
    if (number == null || isNaN(number)) return '0';

    const rules = abbreviations[locale];
    for (const { value, symbol } of rules) {
        if (number >= value) {
            const formatted = (number / value).toFixed(1).replace(/\.0$/, '');
            return formatted + symbol;
        }
    }
    return number.toString();
}


export function formatNumber2(number: number) {
    if (typeof number == undefined) {
        return 0;
    }
    if (number >= 1000000) {
        const million = number / 1000000;
        return million % 1 === 0 ? million + 'M' : million.toFixed(1) + 'M';
    } else if (number >= 1000) {
        const thousand = number / 1000;
        return thousand % 1 === 0 ? thousand + 'K' : thousand.toFixed(1) + 'K';
    } else {
        return number?.toString();
    }
}


export function formatCurrency(number: number): string {
    // 将数字格式化为字符串，保留两位小数
    const formatted = number.toFixed(2);
    // 移除不必要的零和小数点
    const cleaned = formatted.replace(/\.?0+$/, '');
    // 在前面添加美元符号
    return `$${cleaned}`;
}

export const formatNumberWithCommas = (num: number) => {
    // 格式化数字，按照英文习惯加逗号
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

export function isBase64(str: string) {
    const base64Regex = /^(?:[A-Za-z0-9+/]{4})*?(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
    return base64Regex.test(str);
}

/**
 * convert zhipu tool arguments to OpenAI arguments
 * @param response 
 * @returns 
 */
export function adaptToolArguments(response: any) {
    function convertItems(obj: any): any {
        if (Array.isArray(obj)) {
            return obj.map((item: any) => Array.isArray(item) ? item : convertItems(item));
        } else if (obj instanceof Object && Object.prototype.hasOwnProperty.call(obj, 'Items')) {
            if (obj.Items) {
                return convertItems(obj.Items);
            } else {
                return [];
            }
        } else if (obj instanceof Object) {
            return adaptToolArguments(obj);
        }
        return obj;
    }

    for (const key in response) {
        if (Object.prototype.hasOwnProperty.call(response, key) && response[key] instanceof Object) {
            response[key] = convertItems(response[key]);
        }
    }
    return response;
}


export function flattenArray(arr: any[]) {
    return arr.reduce((acc, cur) => {
        if (Array.isArray(cur)) {
            return acc.concat(flattenArray(cur));
        } else {
            return acc.concat(cur);
        }
    }, []);
}


export function containsEmoji(text: string): boolean {
    // 使用正则表达式匹配 Emoji 的 Unicode 范围
    const emojiRegex = /[\u{1F600}-\u{1F64F}|\u{1F300}-\u{1F5FF}|\u{1F680}-\u{1F6FF}|\u{1F1E0}-\u{1F1FF}]/u;
    return emojiRegex.test(text);
}

export const isMobile = () => {
    if (typeof document === 'undefined') {
        return false;
    }
    if (document.body.clientWidth < 768) {
        return true;
    }
    return /mobile|Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent
    );
};

export function loadScript(url: string) {
    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.type = "text/javascript";
        //@ts-ignore
        if (script?.readyState) {  // 仅限IE
            //@ts-ignore
            script.onreadystatechange = function () {
                //@ts-ignore
                if (script.readyState == "loaded" || script.readyState == "complete") {
                    //@ts-ignore
                    script.onreadystatechange = null;
                    resolve(null);
                }
            };
        } else {  // 其他浏览器
            script.onload = function () {
                resolve(null);
            };
        }
        // 设置脚本URL
        script.src = url;

        // 将脚本元素插入到HTML中
        document.getElementsByTagName("head")[0].appendChild(script);
    });

}

export function addBlockQuote(content: string) {
    if (!content.trim()) return '';

    return content.replace(/^(.*)$/gm, '> $1');
}

/**
 * 给颜色加透明度
 * @param hex color,#FFFFFFF
 * @param alpha 0-1
 * @returns 
 */
export function hexToRgba(hexColor: string, opacity: number) {
    if (!hexColor) {
        return '';
    }
    // 确保透明度在0-1范围内
    opacity = Math.min(1, Math.max(0, opacity));

    // 移除#号（如果存在）
    hexColor = hexColor.replace('#', '');

    // 处理3位和6位十六进制颜色
    if (hexColor.length === 3) {
        hexColor = hexColor.split('').map(char => char + char).join('');
    }

    // 解析RGB值
    const r = parseInt(hexColor.substr(0, 2), 16);
    const g = parseInt(hexColor.substr(2, 2), 16);
    const b = parseInt(hexColor.substr(4, 2), 16);

    // 返回RGBA格式的颜色
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export const htmlToText = (html: string) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return doc.body.textContent || "";
};

export async function generateHashName(text: string) {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);

    // 用 SHA-256 算哈希
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

    return hashHex.slice(0, 16);
}

export function openUrl(url: string) {
    // Electron 环境中调用 preload 暴露的 API，用系统浏览器打开
    // @ts-ignore
    if (window.electronAPI?.openExternal) {
        // @ts-ignore
        window.electronAPI.openExternal(url);
        return;
    }

    // @ts-ignore
    if (typeof window.wps !== 'undefined' || typeof window.Application !== 'undefined') {
        (window as any).wps.OAAssist.ShellExecute(url);
        return;
    }

    try {
        const hasExcelOfficeHost = !!(window as any)?.chrome?.webview?.hostObjects?.sync?.excel as any;
        if (hasExcelOfficeHost) {
            const host = (window as any).chrome?.webview?.hostObjects?.sync?.excel;
            host.openUrl(url);
            return;
        }
    } catch (e) {
        // 如果访问属性时出错，说明不是 office 环境
        console.log('Office host check failed:', e);
    }
    try {
        const hasOutlookOfficeHost = !!(window as any)?.chrome?.webview?.hostObjects?.sync?.outlook as any;
        if (hasOutlookOfficeHost) {
            const host = (window as any).chrome?.webview?.hostObjects?.sync?.outlook;
            host.openUrl(url);
            return;
        }
    } catch (e) {
        // 如果访问属性时出错，说明不是 office 环境
        console.log('Office host check failed:', e);
    }
    try {
        const hasWordOfficeHost = !!(window as any)?.chrome?.webview?.hostObjects?.sync?.word as any;
        console.log('hasWordOfficeHost', hasWordOfficeHost);
        if (hasWordOfficeHost) {
            const host = (window as any).chrome?.webview?.hostObjects?.sync?.word;
            host.openUrl(url);
            return;
        }
    } catch (e) {
        // 如果访问属性时出错，说明不是 office 环境
        console.log('Office host check failed:', e);
    }

    window.open(url, '_blank');
}

/**
 * Detect the current operating system from the browser/user agent.
 * Returns a human-readable OS name for use in system prompts / CLI context.
 */
export function getOS(): string {
    const ua = navigator.userAgent;
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Mac/i.test(ua)) return 'macOS';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'Unknown';
}

/**
 * Preprocess text to convert single newlines within a paragraph to markdown line breaks (two trailing spaces + newline).
 * This ensures remarkGfm renders them as `<br/>` instead of paragraph breaks.
 * Paragraphs are separated by double newlines (`\n\n`).
 * Single newlines inside a paragraph are converted to `  \n` (markdown hard break syntax).
 */
export function processLineBreaks(text: string): string {
    if (!text) return text;
    return text.split('\n\n').map(para => {
        if (para.includes('\n')) {
            return para.replace(/\n/g, '  \n');
        }
        return para;
    }).join('\n\n');
export function processLineBreaks(text: string): string {
    if (!text) return text;
    return text.split('\n\n').map(para => {
        if (para.includes('\n')) {
            return para.replace(/\n/g, '  \n');
        }
        return para;
    }).join('\n\n');
}

/**
 * Defensively parse tool_call.function.arguments.
 *
 * Some self-hosted inference servers (vLLM / sglang with a mismatched
 * --tool-call-parser, or thinking models emitting tool calls) produce
 * malformed arguments such as `undefined( {"command": "..."} )` instead of
 * plain JSON. Try strict JSON.parse first, then fall back to extracting the
 * first balanced JSON object/array from the raw text.
 */
export function safeParseToolArguments(raw: string): any {
    if (typeof raw !== 'string') return raw ?? {};
    try {
        return JSON.parse(raw);
    } catch {
        // fallthrough to recovery
    }
    const text = raw.trim();
    // Find the first balanced {...} or [...] block, ignoring braces inside strings.
    const open = text.search(/[{[]/);
    if (open !== -1) {
        const openCh = text[open];
        const closeCh = openCh === '{' ? '}' : ']';
        let depth = 0, inStr = false, esc = false;
        for (let i = open; i < text.length; i++) {
            const ch = text[i];
            if (inStr) {
                if (esc) { esc = false; }
                else if (ch === '\\') { esc = true; }
                else if (ch === '"') { inStr = false; }
                continue;
            }
            if (ch === '"') { inStr = true; continue; }
            if (ch === openCh) depth++;
            else if (ch === closeCh) {
                depth--;
                if (depth === 0) {
                    try {
                        return JSON.parse(text.slice(open, i + 1));
                    } catch {
                        break;
                    }
                }
            }
        }
    }
    // Fallback for the pattern seen from broken tool-call parsers, e.g.
    // `undefined( "command": "skill install create-slide" )` — a call-like
    // wrapper around key/value pairs without enclosing braces. Strip the
    // wrapper and wrap the remainder in braces, then try again.
    const stripped = text.replace(/^\s*[A-Za-z_$][\w$]*\s*\(/, '').replace(/\)\s*$/, '').trim();
    if (stripped !== text && stripped.startsWith('"') && stripped.includes(':')) {
        try {
            return JSON.parse('{' + stripped + '}');
        } catch {
            // fallthrough
        }
    }
    // Unrecoverable: throw a descriptive error so the model can self-correct
    // in the next turn (the caller already wraps tool execution in try/catch
    // and feeds the error message back to the model as a tool response).
    throw new Error(`Invalid tool arguments (not valid JSON): ${text.slice(0, 120)}`);
}
}
