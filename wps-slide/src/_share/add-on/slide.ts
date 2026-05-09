import { ITableOption } from "chat-list/types/api/sheet";
import { Presentation, Slide } from "chat-list/types/api/slide";

// Ensure `wps` is globally accessible
declare const wps: {
    EtApplication: () => typeof window.Application;
    FileSystem: any;
    ApiEvent: any;
};

/**
 * 获取 WPS Application 对象
 */
function getApp(): Wpp.Application {
    if (typeof window !== "undefined" && (window as any).instance?.Application) {
        return (window as any).instance.Application;
    }
    if (typeof window.Application !== "undefined") {
        return window.Application as unknown as Wpp.Application;
    }
    throw new Error("WPS Application 对象未找到，请确认运行环境");
}

/**
 * 将十六进制颜色字符串转为 WPS RGB 十进制整数 (BGR顺序)
 */
function hexToColorInt(hex: string): number {
    const clean = hex.replace(/^#/, "");
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return r + g * 256 + b * 65536;
}

function getExtensionFromMimeType(mimeType: string) {
    const extensions: any = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/gif': 'gif',
        'image/bmp': 'bmp',
        'image/webp': 'webp'
    };
    return extensions[mimeType.toLowerCase()] || 'png';
}

export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph' | 'svg'
    position?: any
} = {
        type: 'html',
        position: ''
    }): Promise<void> => {
    const app = getApp();
    const slide = await app.ActiveWindow.View.Slide;
    const shapes = await slide.Shapes;

    // Default position and size for the new textbox
    const left = 100;
    const top = 100;
    const width = 400;
    const height = 100;

    const shape = await shapes.AddTextbox(
        1, // msoTextOrientationHorizontal
        left,
        top,
        width,
        height
    );
    const textFrame = await shape.TextFrame;
    const textRange = await textFrame.TextRange;
    textRange.Text = text;
}


export async function insertImage(base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) {
    const app = getApp();
    const slide = await app.ActiveWindow.View.Slide;
    const shapes = await slide.Shapes;

    try {
        // 1. Parse Base64 data
        const parts = base64.split(';base64,');
        if (parts.length < 2) return;
        const contentType = parts[0].split(':')[1];
        const extension = getExtensionFromMimeType(contentType);

        // 2. Prepare temp file path
        let tempDir;
        try {
            const presentation = await app.ActivePresentation;
            tempDir = await presentation.Path;
            if (!tempDir) {
                tempDir = await wps.FileSystem.tmpdir();
            }
        } catch (e) {
            tempDir = await wps.FileSystem.tmpdir();
        }
        const tempFilePath = `${tempDir}/wps_temp_img_${Date.now()}.${extension}`;

        // 3. Ensure directory exists
        try {
            await wps.FileSystem.mkdirSync(tempDir);
        } catch (e) { }

        // 4. Convert Base64 to binary and write to file
        const binaryStr = atob(parts[1]);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
        }

        let binaryString = '';
        bytes.forEach(byte => {
            binaryString += String.fromCharCode(byte);
        });

        await wps.FileSystem.writeAsBinaryString(tempFilePath, binaryString);

        // 5. Insert image to Slide
        const left = 100;
        const top = 100;
        const w = width || 300;
        const h = height || 300;

        const shape = await shapes.AddPicture(
            tempFilePath,
            false, // LinkToFile
            true,  // SaveWithDocument
            left,
            top,
            w,
            h
        );

        if (altTitle || altDescription) {
            try {
                await shape.AlternativeText(altTitle || altDescription);
            } catch (e) { }
        }

        // 6. Delete temp file after a delay
        setTimeout(async () => {
            try {
                await wps.FileSystem.Remove(tempFilePath);
            } catch (e) { }
        }, 5000);
    } catch (error) {
        console.error("insertImage failed:", error);
    }
}

export const insertTable = async (values: string[][], options: ITableOption) => {
    const {
        headerRowColor = '#80cf9c',
        headerFontColor = '#000000',
        firstRowColor = '#ffffff',
        secondRowColor = '#eaf8f0',
        footerRowColor = '#bbe7cc',
        borderColor = '#EDEDED',
        rowFontColor = '#000000',
        theme = 'LIGHT_GREY',
    } = options;

    const app = getApp();
    const slide = await app.ActiveWindow.View.Slide;
    const shapes = await slide.Shapes;

    const rowCount = values.length;
    const colCount = values[0]?.length ?? 0;

    const left = 100;
    const top = 100;
    const width = 500;
    const height = 200;

    const shape = await shapes.AddTable(rowCount, colCount, left, top, width, height);
    const table = await shape.Table;

    for (let r = 1; r <= rowCount; r++) {
        for (let c = 1; c <= colCount; c++) {
            const cell = await table.Cell(r, c);
            const cellTr = await cell.Shape.TextFrame.TextRange;
            cellTr.Text = values[r - 1][c - 1] || "";

            // Apply styling
            const cellShape = await cell.Shape;
            const fill = await cellShape.Fill;
            fill.Solid();

            if (r === 1) {
                fill.ForeColor.RGB = hexToColorInt(headerRowColor);
                cellTr.Font.Color.RGB = hexToColorInt(headerFontColor);
                cellTr.Font.Bold = true;
            } else {
                const bgColor = r % 2 === 0 ? secondRowColor : firstRowColor;
                fill.ForeColor.RGB = hexToColorInt(bgColor);
                cellTr.Font.Color.RGB = hexToColorInt(rowFontColor);
            }

            // Borders
            const cellBorders = await cell.Borders;
            const borderColorsInt = hexToColorInt(borderColor);
            for (let i = 1; i <= 4; i++) {
                const border = await cellBorders.Item(i);
                border.ForeColor.RGB = borderColorsInt;
                border.Weight = 1;
            }
        }
    }
}

export const getSelectedText = async (): Promise<string> => {
    const app = getApp();
    const selection = await app.ActiveWindow.Selection;
    const type = await selection.Type;
    // ppSelectionText = 3
    if (type === 3) {
        const textRange = await selection.TextRange;
        return await textRange.Text;
    }
    return "";
}

export const getDocumentContent = async () => {
    return '';
}

export const registSelectEvent = (callback: (text: string) => void) => {
    // const handler = () => {
    //     if (callback) {
    //         callback('');
    //     }
    // }
    // Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, handler);


    // return () => {
    //     return Office.context.document.removeHandlerAsync(Office.EventType.DocumentSelectionChanged, {
    //         handler: handler
    //     });
    // }
}

export const getSelectedImageInfo = (): Promise<{ title: string, description: string }> => {

    return null;
}

export async function generateSlide(elements: Slide[]) {


}


export const createNewSlide = async () => {

}

let slideCount = 0;
export async function createPage(title: string, text: string, list?: string[], image?: { src: string, height?: number, width?: number }, notes?: string) {

}

export async function createCover(title: string, subTitle: string) {

}

export async function createEnd(endText: string) {

}
export function deselect() {
    // doc.selectedText = '';
}

export function runScript(code: string) {
    return eval(`(${code})()`);
}

export const getSelectedSlides = async (): Promise<{ id: string, num: number, texts: string[] }[]> => {

}

export const getSlides = async (isSelected: boolean = false) => {

}

export async function getSlidesText(id?: string): Promise<{ id: string, texts: string[] }[]> {
    return [];
}
export const setSpeakerNote = async (id: string) => {
    return;
}

export async function insertSlidesFromBase64(base64: string) {

}


export const openDialog = async (fullUrl: string, options: any = {}, callback?: (result: any) => void): Promise<void> => {

}



export const generatePresentation = async (presentation: Presentation) => {

}