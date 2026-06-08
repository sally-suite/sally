/// <reference types="wpp-jsapi-declare" />

declare const wps: any;

import { CellStyle, FriendlyTableOptions, FriendlyTableUpdateOptions, ShapeInfo, ShapeParams, ShapeStyle, SlideInfo, TextStyleParams } from "chat-list/types/api/slide";

/**
 * Conversion utility: 1 inch = 72 points
 */
const INCH_TO_POINTS = 72;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * WPS JS API 迁移实现
 * 将 Office JS 蛇形命名接口迁移到 WPS JS API
 *
 * WPS JS API 文档参考：https://solution.wps.cn/docs/client/api/PPT/
 *
 * 说明：
 * - WPS JS API 使用 PascalCase 风格（如 Slides.Item(index)、Shape.Left 等）
 * - 坐标/尺寸单位：WPS JS API 使用 pt（磅），Office JS 接口中部分方法使用英寸，需注意转换
 * - slideId：WPS JS 内部用数字 SlideID 或 1-based index，此处封装统一用字符串 SlideID
 * - shapeId：WPS JS 内部用 Shape.Id（数字），此处封装统一用字符串
 */

// ===================== 类型定义 =====================

// export interface SlideInfo {
//     slideId: string;
//     num: number;
//     shapes?: ShapeInfo[];
//     texts?: string[];
//     selected?: boolean;
// }

// export interface ShapeInfo {
//     shapeId: string;
//     type: string;
//     left: number;
//     top: number;
//     width: number;
//     height: number;
//     text?: string;
//     table?: string[][];
//     style?: ShapeStyle;
// }

// export interface ShapeStyle {
//     fillColor?: string;
//     fillType?: "solid" | "none" | "transparent";
//     borderColor?: string;
//     borderWidth?: number;
//     borderStyle?: "solid" | "dash" | "none";
//     shadow?: boolean;
//     opacity?: number;
//     align?: "left" | "center" | "right" | "justify";
//     font?: {
//         name?: string;
//         color?: string;
//         size?: number;
//         bold?: boolean;
//         italic?: boolean;
//         underline?: boolean;
//     };
// }

// export interface ShapeParams {
//     type: "textbox" | "rectangle" | "ellipse" | "line" | "image" | "roundRectangle";
//     left?: number;
//     top?: number;
//     width?: number;
//     height?: number;
//     text?: string;
//     style?: ShapeStyle;
// }

// export interface TextStyleParams {
//     paragraphIndex?: number;
//     runIndex?: number;
//     font?: {
//         name?: string;
//         size?: number;
//         bold?: boolean;
//         italic?: boolean;
//         color?: string;
//         underline?: boolean;
//     };
//     align?: "left" | "center" | "right" | "justify";
// }

// export interface CellStyle {
//     bold?: boolean;
//     italic?: boolean;
//     fontSize?: number;
//     color?: string;
//     background?: string;
//     align?: "left" | "center" | "right";
//     valign?: "top" | "middle" | "bottom";
//     border?: string;
//     padding?: number | [number, number] | [number, number, number, number];
// }

// export interface FriendlyTableOptions {
//     data: string[][];
//     layout?: { left?: number; top?: number; width?: number; height?: number };
//     theme?: string;
//     hasHeader?: boolean;
//     columns?: { width?: number; align?: "left" | "center" | "right" }[];
//     rows?: { height?: number }[];
//     merges?: { row: number; col: number; rowSpan: number; colSpan: number }[];
//     cells?: Record<string, CellStyle>;
//     cellStyle?: CellStyle;
// }

// export interface FriendlyTableUpdateOptions {
//     cells?: Record<string, CellStyle & { text?: string }>;
//     cellStyle?: CellStyle;
//     layout?: { left?: number; top?: number; width?: number; height?: number };
//     data?: string[][];
// }

// ===================== 工具函数 =====================

/**
 * 获取 WPS Application 对象（适配 WebOffice SDK 和桌面加载项两种环境）
 */
function getApp(): Wpp.Application {
    // WebOffice SDK 环境：window.instance.Application
    if (typeof window !== "undefined" && (window as any).instance?.Application) {
        return (window as any).instance.Application;
    }
    // 桌面加载项环境：全局 Application
    if (typeof window.Application !== "undefined") {
        return window.Application as unknown as Wpp.Application;
    }
    throw new Error("WPS Application 对象未找到，请确认运行环境");
}

/**
 * 根据 slideId（字符串）获取 WPS Slide 对象
 * WPS JS API 中 SlideID 为数字，Slides.Item(index) 用 1-based index
 */
async function getSlideById(slideId: string): Promise<any> {
    const app = getApp();
    const presentation = await app.ActivePresentation;
    const slides = await presentation.Slides;
    const count = await slides.Count;

    const targetId = parseInt(slideId, 10);
    for (let i = 1; i <= count; i++) {
        const slide = await slides.Item(i);
        const id = await slide.SlideID;
        if (id === targetId) {
            return slide;
        }
    }
    throw new Error(`Not found slideId=${slideId} of slide`);
}

/**
 * 根据 shapeId（字符串）从指定幻灯片获取 WPS Shape 对象
 */
async function getShapeById(slide: any, shapeId: string): Promise<any> {
    const shapes = await slide.Shapes;
    const count = await shapes.Count;
    const targetId = parseInt(shapeId, 10);
    for (let i = 1; i <= count; i++) {
        const shape = await shapes.Item(i);
        const id = await shape.Id;
        if (id === targetId) {
            return shape;
        }
    }
    throw new Error(`Not found shapeId=${shapeId} of shape`);
}

/**
 * 将 ShapeStyle 应用到 WPS Shape 对象
 */
async function applyShapeStyle(shape: any, style: ShapeStyle): Promise<void> {
    if (style.fillColor !== undefined || style.fillType !== undefined) {
        const fill = await shape.Fill;
        if (style.fillType === "none" || style.fillType === "transparent") {
            fill.Visible = false;
        } else if (style.fillColor) {
            // WPS 使用十进制颜色值，需将 hex 转换
            const colorInt = hexToColorInt(style.fillColor);
            fill.ForeColor.RGB = colorInt;
            fill.Solid();
        }
    }
    if (style.borderColor !== undefined || style.borderWidth !== undefined || style.borderStyle !== undefined) {
        const line = await shape.Line;
        if (style.borderStyle === "none" || style.borderWidth === 0) {
            line.Visible = false;
        } else {
            line.Visible = true;
            if (style.borderColor) {
                const colorInt = hexToColorInt(style.borderColor);
                line.ForeColor.RGB = colorInt;
            }
            if (style.borderWidth !== undefined) {
                line.Weight = style.borderWidth;
            }
            if (style.borderStyle === "dash") {
                // WPS LineStyle: msoLineDash = 4
                line.DashStyle = 4;
            } else {
                // solid: msoLineSolid = 1
                line.DashStyle = 1;
            }
        }
    }
    if (style.opacity !== undefined) {
        // WPS Transparency 0-1，opacity 转换：transparency = 1 - opacity
        const fill = await shape.Fill;
        fill.Transparency = 1 - style.opacity;
    }
    if (style.shadow !== undefined) {
        const shadow = await shape.Shadow;
        if (style.shadow) {
            shadow.Visible = true;
            // 默认设置一个常用的阴影效果 (对应 msoShadow17)
            shadow.Type = 21;
            shadow.ForeColor.RGB = hexToColorInt("#000000"); // 黑色
            shadow.Transparency = 0.6; // 50% 透明度
            shadow.OffsetX = 2;
            shadow.OffsetY = 2;
            shadow.Size = 100; // 1-200
            shadow.Blur = 4;

        } else {
            shadow.Visible = false;
        }
    }
    if (style.font) {
        try {
            const textFrame = await shape.TextFrame;
            const textRange = await textFrame.TextRange;
            const font = await textRange.Font;
            if (style.font.name) font.Name = style.font.name;
            if (style.font.size !== undefined) font.Size = style.font.size;
            if (style.font.bold !== undefined) font.Bold = style.font.bold;
            if (style.font.italic !== undefined) font.Italic = style.font.italic;
            if (style.font.underline !== undefined) font.Underline = style.font.underline;
            if (style.font.color) {
                font.Color.RGB = hexToColorInt(style.font.color);
            }
        } catch (_) {
            // 形状无文本框时忽略
        }
    }
    if (style.align) {
        try {
            const textFrame = await shape.TextFrame;
            const textRange = await textFrame.TextRange;

            const alignMap: Record<string, number> = {
                left: 1,    // ppAlignLeft
                center: 2,  // ppAlignCenter
                right: 3,   // ppAlignRight
                justify: 4, // ppAlignJustify
            };
            const alignValue = alignMap[style.align] ?? 1;
            textRange.ParagraphFormat.Alignment = alignValue;
        } catch (e) {
            console.log(e)
            // 忽略
        }
    }
}

/**
 * 将十六进制颜色字符串转为 WPS RGB 十进制整数 (BGR顺序)
 * WPS RGB() 接收 RRGGBB 整数，格式同 MS Office
 */
function hexToColorInt(hex: string): number {
    const clean = hex.replace(/^#/, "");
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    // WPS RGB = R + G*256 + B*65536
    return r + g * 256 + b * 65536;
}

/**
 * 将 WPS RGB 十进制整数转为十六进制颜色字符串
 */
function colorIntToHex(colorInt: number): string {
    const r = colorInt & 0xFF;
    const g = (colorInt >> 8) & 0xFF;
    const b = (colorInt >> 16) & 0xFF;
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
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

/**
 * 读取 WPS Shape 信息，返回 ShapeInfo 结构
 */
async function readShapeInfo(shape: any): Promise<ShapeInfo> {
    const id = await shape.Id;
    const typeInt = await shape.Type;

    let typeStr: string = String(typeInt);

    // WPS MsoShapeType 映射
    // msoAutoShape: 1, msoLine: 9, msoPicture: 13, msoTextBox: 17, msoTable: 19, msoPlaceholder: 14, msoGroup: 6, msoFreeform: 5
    if (typeInt === 17 || typeInt === 14) {
        typeStr = "textbox";
    } else if (typeInt === 9) {
        typeStr = "line";
    } else if (typeInt === 13) {
        typeStr = "image";
    } else if (typeInt === 19) {
        typeStr = "table";
    } else if (typeInt === 1) {
        const autoType = await shape.AutoShapeType;
        // msoShapeRectangle: 1, msoShapeOval: 9, msoShapeRoundedRectangle: 5
        if (autoType === 1) {
            typeStr = "rectangle";
        } else if (autoType === 9) {
            typeStr = "ellipse";
        } else if (autoType === 5) {
            typeStr = "roundRectangle";
        } else {
            typeStr = "rectangle";
        }
    }
    console.log(shape)
    const left = await shape.Left;
    const top = await shape.Top;
    const width = await shape.Width;
    const height = await shape.Height;

    let text: string | undefined;
    try {
        const tf = await shape.TextFrame;
        const tr = await tf.TextRange;
        text = await tr.Text;
    } catch (_) { }

    let table: string[][] | undefined;
    try {
        const tbl = await shape.Table;
        if (tbl) {
            const rowCount = await tbl.Rows.Count;
            const colCount = await tbl.Columns.Count;
            table = [];
            for (let r = 1; r <= rowCount; r++) {
                const row: string[] = [];
                for (let c = 1; c <= colCount; c++) {
                    const cell = await tbl.Cell(r, c);
                    const cellText = await cell.Shape.TextFrame.TextRange.Text;
                    row.push(cellText);
                }
                table.push(row);
            }
        }
    } catch (_) { }

    return {
        shapeId: String(id),
        type: typeStr,
        left: round2(left / INCH_TO_POINTS),
        top: round2(top / INCH_TO_POINTS),
        width: round2(width / INCH_TO_POINTS),
        height: round2(height / INCH_TO_POINTS),
        text,
        table,
    };
}

// ===================== 蛇形命名接口实现 =====================

/**
 * 获取所有幻灯片概览
 * 对应 ISlideService.get_slides_overview
 */
export async function get_slides_overview(): Promise<{
    width: number;
    height: number;
    slides: SlideInfo[]
}> {
    const app = getApp();
    const presentation = await app.ActivePresentation;
    const slides = await presentation.Slides;
    const count = await slides.Count;

    const pageSetup = await presentation.PageSetup;
    const width = await pageSetup.SlideWidth;
    const height = await pageSetup.SlideHeight;

    const result: SlideInfo[] = [];
    for (let i = 1; i <= count; i++) {
        const slide = await slides.Item(i);
        const slideId = await slide.SlideID;
        const shapes = await slide.Shapes;
        const shapeCount = await shapes.Count;

        const texts: string[] = [];
        const shapeInfos: ShapeInfo[] = [];
        for (let j = 1; j <= shapeCount; j++) {
            const shape = await shapes.Item(j);
            const info = await readShapeInfo(shape);
            shapeInfos.push(info);
            if (info.text) texts.push(info.text);
        }

        result.push({
            slideId: String(slideId),
            num: i,
            shapes: shapeInfos,
            texts,
        });
    }
    return {
        width: round2(width / INCH_TO_POINTS),
        height: round2(height / INCH_TO_POINTS),
        slides: result
    };
}

/**
 * 获取单张幻灯片详情
 * 对应 ISlideService.get_slide_detail
 */
export async function get_slide_detail(slideId: string): Promise<SlideInfo> {
    const app = getApp();
    const presentation = await app.ActivePresentation;
    const pageSetup = await presentation.PageSetup;
    const slideWidth = await pageSetup.SlideWidth;
    const slideHeight = await pageSetup.SlideHeight;

    const slide = await getSlideById(slideId);
    const num = await slide.SlideIndex;
    const shapes = await slide.Shapes;
    const shapeCount = await shapes.Count;

    const texts: string[] = [];
    const shapeInfos: ShapeInfo[] = [];
    for (let j = 1; j <= shapeCount; j++) {
        const shape = await shapes.Item(j);
        const info = await readShapeInfo(shape);
        shapeInfos.push(info);
        if (info.text) texts.push(info.text);
    }

    return {
        slideId,
        num,
        shapes: shapeInfos,
        texts,
        width: `${round2(slideWidth / INCH_TO_POINTS)}in`,
        height: `${round2(slideHeight / INCH_TO_POINTS)}in`,
    };
}

/**
 * 获取当前选区（选中的幻灯片和形状 ID）
 * 对应 ISlideService.get_selection
 */
export async function get_selection(): Promise<{ slides: string[]; shapes: ShapeInfo[], width?: string, height?: string }> {
    const app = getApp();
    const presentation = await app.ActivePresentation;
    const pageSetup = await presentation.PageSetup;
    const slideWidth = await pageSetup.SlideWidth;
    const slideHeight = await pageSetup.SlideHeight;

    const selection = await app.ActiveWindow.Selection;
    const selType = await selection.Type;
    console.log(selType)
    const slideIds: string[] = [];
    const shapes: ShapeInfo[] = [];

    // selType:0=None 1=Slides, 2=Shape, 3=Text
    if (selType === 1) {
        // 幻灯片选中
        const slideRange = await selection.SlideRange;
        const count = await slideRange.Count;
        for (let i = 1; i <= count; i++) {
            const slide = await slideRange.Item(i);
            const id = await slide.SlideID;
            slideIds.push(String(id));
        }
    } else if (selType === 2 || selType === 3) {
        // 形状/文本选中
        const shapeRange = await selection.ShapeRange;
        const count = await shapeRange.Count;
        for (let i = 1; i <= count; i++) {
            const shape = await shapeRange.Item(i);
            const info = await readShapeInfo(shape);
            if (info) shapes.push(info);
        }
        // 同时记录当前页 slideId
        const currentSlide = await app.ActiveWindow.View.Slide;
        const sid = await currentSlide.SlideID;
        slideIds.push(String(sid));
    }

    return {
        slides: slideIds,
        shapes,
        width: `${round2(slideWidth / INCH_TO_POINTS)}in`,
        height: `${round2(slideHeight / INCH_TO_POINTS)}in`,
    };
}

/**
 * 添加幻灯片
 * 对应 ISlideService.add_slide
 *
 * WPS JS API：Slides.AddSlide(Index, Layout?)
 * 注意：WPS WebOffice 版本的 AddSlide 支持通过 LayoutUrl 传入布局文件
 */
export async function add_slide(params: {
    afterSlideId?: string;
    layoutName?: string;
    duplicateFromId?: string;
}): Promise<{ slideId: string; num: number }> {
    const app = getApp();
    const presentation = await app.ActivePresentation;
    const slides = await presentation.Slides;

    // 确定插入位置（1-based index）
    let insertIndex = (await slides.Count) + 1;
    if (params.afterSlideId) {
        const afterSlide = await getSlideById(params.afterSlideId);
        const afterIndex = await afterSlide.SlideIndex;
        insertIndex = afterIndex + 1;
    }

    if (params.duplicateFromId) {
        // 复制已有幻灯片：先获取源幻灯片 index，再复制
        const srcSlide = await getSlideById(params.duplicateFromId);
        await srcSlide.Copy();
        // 粘贴到指定位置
        await slides.Paste(insertIndex);
        const newSlide = await slides.Item(insertIndex);
        const newId = await newSlide.SlideID;
        return { slideId: String(newId), num: insertIndex };
    }

    // WPS JS API 布局枚举：ppLayoutBlank=12，默认用空白或 ppLayoutTitleOnly=11
    // 若有 layoutName 可尝试按名查找 SlideLayout，此处简化为默认布局
    const layoutIndex = 12; // ppLayoutBlank
    let customLayout = app.Presentations.Item(1).Slides.Item(1).Master.CustomLayouts.Item(1)
    await slides.AddSlide(insertIndex, customLayout);

    const newSlide = await slides.Item(insertIndex);
    const newId = await newSlide.SlideID;

    // 清除默认占位符元素（如标题框、内容框等），提供空白画布
    const shapes = await newSlide.Shapes;
    const shapeCount = await shapes.Count;
    for (let i = shapeCount; i >= 1; i--) {
        const shape = await shapes.Item(i);
        await shape.Delete();
    }

    return { slideId: String(newId), num: insertIndex };
}

/**
 * 删除幻灯片
 * 对应 ISlideService.delete_slide
 */
export async function delete_slide(slideId: string): Promise<{ success: boolean }> {
    try {
        const slide = await getSlideById(slideId);
        await slide.Delete();
        return { success: true };
    } catch (e) {
        console.error("delete_slide 失败:", e);
        return { success: false };
    }
}

/**
 * 清空幻灯片中的所有内容（删除所有形状，保留幻灯片本身）
 * 对应 ISlideService.clear_slide
 */
export async function clear_slide(slideId: string): Promise<{ success: boolean }> {
    try {
        const slide = await getSlideById(slideId);
        const shapes = await slide.Shapes;
        const count = await shapes.Count;

        // 从后往前遍历删除，避免索引变化问题
        for (let i = count; i >= 1; i--) {
            const shape = await shapes.Item(i);
            await shape.Delete();
        }

        return { success: true };
    } catch (e) {
        console.error("clear_slide 失败:", e);
        return { success: false };
    }
}

/**
 * 重新排序幻灯片
 * 对应 ISlideService.reorder_slides
 *
 * WPS JS API：Slide.MoveTo(toIndex) 逐个移动实现重排
 */
export async function reorder_slides(slideIds: string[]): Promise<{ order: string[] }> {
    const app = getApp();
    const presentation = await app.ActivePresentation;
    const slides = await presentation.Slides;

    // 按目标顺序逐个移动（从前往后）
    for (let targetIndex = 1; targetIndex <= slideIds.length; targetIndex++) {
        const slideId = slideIds[targetIndex - 1];
        const slide = await getSlideById(slideId);
        await slide.MoveTo(targetIndex);
    }

    return { order: slideIds };
}

/**
 * 在指定幻灯片上添加形状
 * 对应 ISlideService.add_shape
 */
export async function add_shape(
    slideId: string,
    params: {
        type: "textbox" | "rectangle" | "ellipse" | "line" | "image" | "roundRectangle";
        left: number;
        top: number;
        width: number;
        height: number;
        text?: string;
        style?: ShapeStyle;
    }
): Promise<ShapeInfo> {
    const slide = await getSlideById(slideId);
    const shapes = await slide.Shapes;

    // WPS AddShape 使用 MSO 枚举值
    // msoShapeRectangle=1, msoShapeOval=9, msoShapeLine(用 AddLine), TextBox 用 AddTextbox
    let shape: any;

    if (params.type === "textbox") {
        shape = await shapes.AddTextbox(
            1, // msoTextOrientationHorizontal
            params.left * INCH_TO_POINTS,
            params.top * INCH_TO_POINTS,
            params.width * INCH_TO_POINTS,
            params.height * INCH_TO_POINTS
        );
    } else if (params.type === "line") {
        shape = await shapes.AddLine(
            params.left * INCH_TO_POINTS,
            params.top * INCH_TO_POINTS,
            (params.left + params.width) * INCH_TO_POINTS,
            (params.top + params.height) * INCH_TO_POINTS
        );
    } else {
        // 形状类型映射到 WPS MsoAutoShapeType
        const shapeTypeMap: Record<string, number> = {
            rectangle: 1,      // msoShapeRectangle
            ellipse: 9,        // msoShapeOval
            roundRectangle: 5, // msoShapeRoundedRectangle
        };
        const msoType = shapeTypeMap[params.type] ?? 1;
        shape = await shapes.AddShape(
            msoType,
            params.left * INCH_TO_POINTS,
            params.top * INCH_TO_POINTS,
            params.width * INCH_TO_POINTS,
            params.height * INCH_TO_POINTS
        );
    }

    // 设置文本
    if (params.text) {
        const tf = await shape.TextFrame;
        const tr = await tf.TextRange;
        tr.Text = params.text;
    }

    // 应用样式
    if (params.style) {
        await applyShapeStyle(shape, params.style);
    }

    return await readShapeInfo(shape);
}

/**
 * 更新形状属性
 * 对应 ISlideService.update_shape
 */
export async function update_shape(
    slideId: string,
    shapeId: string,
    params: Partial<ShapeParams>
): Promise<ShapeInfo> {
    const slide = await getSlideById(slideId);
    const shape = await getShapeById(slide, shapeId);

    if (params.left !== undefined) shape.Left = params.left * INCH_TO_POINTS;
    if (params.top !== undefined) shape.Top = params.top * INCH_TO_POINTS;
    if (params.width !== undefined) shape.Width = params.width * INCH_TO_POINTS;
    if (params.height !== undefined) shape.Height = params.height * INCH_TO_POINTS;
    if (params.text !== undefined) {
        const tf = await shape.TextFrame;
        const tr = await tf.TextRange;
        tr.Text = params.text;
    }
    if (params.style) {
        await applyShapeStyle(shape, params.style);
    }

    return await readShapeInfo(shape);
}

/**
 * 删除形状
 * 对应 ISlideService.delete_shape
 */
export async function delete_shape(
    slideId: string,
    shapeId: string
): Promise<{ success: boolean }> {
    try {
        const slide = await getSlideById(slideId);
        const shape = await getShapeById(slide, shapeId);
        await shape.Delete();
        return { success: true };
    } catch (e) {
        console.error("delete_shape 失败:", e);
        return { success: false };
    }
}

/**
 * 设置形状文本内容
 * 对应 ISlideService.set_text
 */
export async function set_text(
    slideId: string,
    shapeId: string,
    text: string,
    style?: TextStyleParams
): Promise<ShapeInfo> {
    const slide = await getSlideById(slideId);
    const shape = await getShapeById(slide, shapeId);
    const tf = await shape.TextFrame;
    const tr = await tf.TextRange;
    tr.Text = text;

    if (style) {
        await set_text_style(slideId, shapeId, style);
    }

    return await readShapeInfo(shape);
}

/**
 * 设置形状文本样式
 * 对应 ISlideService.set_text_style
 */
export async function set_text_style(
    slideId: string,
    shapeId: string,
    params: TextStyleParams
): Promise<ShapeInfo> {
    const slide = await getSlideById(slideId);
    const shape = await getShapeById(slide, shapeId);
    const tf = await shape.TextFrame;
    const tr = await tf.TextRange;

    // 获取目标段落和文字区间
    const targetRange = tr;
    // if (params.paragraphIndex !== undefined) {
    //     const paragraphs = await tr.Paragraphs();
    //     const para = await paragraphs.Item(params.paragraphIndex + 1); // 转为 1-based
    //     if (params.runIndex !== undefined) {
    //         const runs = await para.Runs();
    //         targetRange = await runs.Item(params.runIndex + 1);
    //     } else {
    //         targetRange = para;
    //     }
    // } else {
    //     targetRange = tr;
    // }

    if (params.font) {
        const font = await targetRange.Font;
        if (params.font.name) font.Name = params.font.name;
        if (params.font.size !== undefined) font.Size = params.font.size;
        if (params.font.bold !== undefined) font.Bold = params.font.bold;
        if (params.font.italic !== undefined) font.Italic = params.font.italic;
        if (params.font.underline !== undefined) font.Underline = params.font.underline;
        if (params.font.color) {
            font.Color.RGB = hexToColorInt(params.font.color);
        }
    }

    if (params.align) {
        const alignMap: Record<string, number> = {
            left: 1,
            center: 2,
            right: 3,
            justify: 4,
        };
        const pf = await targetRange.ParagraphFormat;
        pf.Alignment = alignMap[params.align] ?? 1;
    }

    return await readShapeInfo(shape);
}

/**
 * 查找并替换文本
 * 对应 ISlideService.find_replace_text
 */
export async function find_replace_text(params: {
    find: string;
    replace: string;
    slideIds?: string[];
    matchCase?: boolean;
}): Promise<{ replacedCount: number }> {
    const app = getApp();
    const presentation = await app.ActivePresentation;
    const slides = await presentation.Slides;
    const count = await slides.Count;
    let replacedCount = 0;

    const targetSlideIds = new Set(params.slideIds);

    for (let i = 1; i <= count; i++) {
        const slide = await slides.Item(i);
        const slideId = await slide.SlideID;

        if (params.slideIds && !targetSlideIds.has(String(slideId))) {
            continue;
        }

        const shapes = await slide.Shapes;
        const shapeCount = await shapes.Count;
        for (let j = 1; j <= shapeCount; j++) {
            try {
                const shape = await shapes.Item(j);
                const tf = await shape.TextFrame;
                const tr = await tf.TextRange;
                const currentText: string = await tr.Text;

                if (!currentText) continue;

                const flags = params.matchCase ? "g" : "gi";
                const escapedFind = params.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                const regex = new RegExp(escapedFind, flags);
                const matches = currentText.match(regex);
                if (matches) {
                    const newText = currentText.replace(regex, params.replace);
                    tr.Text = newText;
                    replacedCount += matches.length;
                }
            } catch (_) {
                // 跳过无文本框的形状
            }
        }
    }

    return { replacedCount };
}

/**
 * 设置形状样式
 * 对应 ISlideService.set_shape_style
 */
export async function set_shape_style(
    slideId: string,
    shapeId: string,
    params: ShapeStyle
): Promise<ShapeInfo> {
    const slide = await getSlideById(slideId);
    const shape = await getShapeById(slide, shapeId);
    await applyShapeStyle(shape, params);
    return await readShapeInfo(shape);
}

/**
 * 设置形状位置和尺寸
 * 对应 ISlideService.set_shape_geometry
 */
export async function set_shape_geometry(
    slideId: string,
    shapeId: string,
    params: {
        left?: number;
        top?: number;
        width?: number;
        height?: number;
        rotation?: number;
    }
): Promise<ShapeInfo> {
    const slide = await getSlideById(slideId);
    const shape = await getShapeById(slide, shapeId);

    if (params.left !== undefined) shape.Left = params.left * INCH_TO_POINTS;
    if (params.top !== undefined) shape.Top = params.top * INCH_TO_POINTS;
    if (params.width !== undefined) shape.Width = params.width * INCH_TO_POINTS;
    if (params.height !== undefined) shape.Height = params.height * INCH_TO_POINTS;
    if (params.rotation !== undefined) shape.Rotation = params.rotation;

    return await readShapeInfo(shape);
}

/**
 * 设置幻灯片背景
 * 对应 ISlideService.set_slide_background
 */
export async function set_slide_background(
    slideId: string,
    params: {
        type: "color" | "image" | "none";
        color?: string;
        imageBase64?: string;
    }
): Promise<{ slideId: string }> {
    const slide = await getSlideById(slideId);
    const background = await slide.Background;
    const fill = await background.Fill;

    if (params.type === "none") {
        await fill.Visible(false);
    } else if (params.type === "color" && params.color) {
        await fill.Solid();
        const colorInt = hexToColorInt(params.color);
        fill.ForeColor.RGB = colorInt;
    } else if (params.type === "image" && params.imageBase64) {
        // WPS JS API 暂不直接支持 base64 设置背景图，
        // 需先将 base64 写入临时文件或通过 PictureUserFillURL 方式
        // 此处作为示例：尝试通过 UserPicture 设置（桌面版 WPS 支持文件路径）
        // WebOffice 环境需上传图片获取 URL 后再设置
        console.warn("set_slide_background: imageBase64 模式在 WPS WebOffice 中需先上传获取 URL，此处为桌面环境实现");
        await fill.UserPicture(params.imageBase64); // 桌面版：传文件路径
    }

    return { slideId };
}

/**
 * 插入图片到指定幻灯片
 * 对应 ISlideService.insert_image
 */
export async function insert_image(
    slideId: string,
    params: {
        base64?: string;
        url?: string;
        left: number;
        top: number;
        width: number;
        height: number;
        altText?: string;
    }
): Promise<ShapeInfo> {
    const slide = await getSlideById(slideId);
    const shapes = await slide.Shapes;

    let shape: any;

    if (params.url) {
        // 通过 URL 插入图片
        shape = await shapes.AddPicture(
            params.url,
            false, // LinkToFile
            true,  // SaveWithDocument
            params.left * INCH_TO_POINTS,
            params.top * INCH_TO_POINTS,
            params.width * INCH_TO_POINTS,
            params.height * INCH_TO_POINTS
        );
    } else if (params.base64) {
        try {
            // 1. 解析Base64数据
            const parts = params.base64.split(';base64,');
            const contentType = parts[0].split(':')[1];
            const extension = getExtensionFromMimeType(contentType);

            const app = getApp();
            let tempDir;
            try {
                // 尝试使用活动演示文稿的路径
                const presentation = await app.ActivePresentation;
                tempDir = await presentation.Path;
                if (!tempDir) {
                    tempDir = await wps.FileSystem.tmpdir();
                }
            } catch (e) {
                tempDir = await wps.FileSystem.tmpdir();
            }
            const tempFilePath = `${tempDir}/wps_temp_img_${Date.now()}.${extension}`;

            // 3. 确保目录存在
            try {
                await wps.FileSystem.mkdirSync(tempDir);
            } catch (e) {
                // 忽略
            }

            // 4. 将Base64转换为二进制数据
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

            // 5. 插入图片到Slide
            shape = await shapes.AddPicture(
                tempFilePath,
                false,
                true,
                params.left * INCH_TO_POINTS,
                params.top * INCH_TO_POINTS,
                params.width * INCH_TO_POINTS,
                params.height * INCH_TO_POINTS
            );

            // 6. 延迟删除临时文件
            setTimeout(async () => {
                try {
                    await wps.FileSystem.Remove(tempFilePath);
                } catch (e) {
                    console.warn("删除临时文件失败:", e);
                }
            }, 5000);
        } catch (error: any) {
            console.error("插入Base64图片失败:", error);
            throw new Error("插入Base64图片失败: " + error.message);
        }
    } else {
        throw new Error("insert_image 需提供 url 或 base64 参数");
    }

    if (params.altText) {
        await shape.AlternativeText(params.altText);
    }

    return await readShapeInfo(shape);
}

/**
 * 在幻灯片中添加表格
 * 对应 ISlideService.add_table
 */
export async function add_table(
    slideId: string,
    params: FriendlyTableOptions
): Promise<ShapeInfo> {
    const slide = await getSlideById(slideId);
    const shapes = await slide.Shapes;

    const data = params.data;
    const rowCount = data.length;
    const colCount = data[0]?.length ?? 0;

    // 位置和尺寸（pt）
    const left = (params.layout?.left ?? 0.7) * INCH_TO_POINTS;
    const top = (params.layout?.top ?? 1.4) * INCH_TO_POINTS;
    const width = (params.layout?.width ?? 8.3) * INCH_TO_POINTS;
    const height = (params.layout?.height ?? 2.8) * INCH_TO_POINTS;

    // WPS AddTable(rows, cols, left, top, width, height)
    const shape = await shapes.AddTable(rowCount, colCount, left, top, width, height);
    const table = await shape.Table;

    // 如果没有指定样式，默认使用三线表
    const isDefaultStyle = !params.cellStyle && !params.cells;
    if (isDefaultStyle) {
        // 关闭默认的表格主题样式（如蓝色背景、条纹行等）
        table.FirstRow = false;
        table.LastRow = false;
        table.FirstCol = false;
        table.LastCol = false;
        table.HorizBand = false;
        table.VertBand = false;

        // 设置表格形状本身无填充
        const shapeFill = await shape.Fill;
        shapeFill.Visible = 0;
        // shapeFill.Background();
    }

    // 1. 填充数据并应用基础样式
    for (let r = 0; r < rowCount; r++) {
        for (let c = 0; c < colCount; c++) {
            const cell = await table.Cell(r + 1, c + 1);
            const cellTf = await cell.Shape.TextFrame;
            const cellTr = await cellTf.TextRange;
            cellTr.Text = data[r][c] ?? "";

            // 表头样式
            if (r === 0 && params.hasHeader !== false) {
                cellTr.Font.Bold = true;
            } else {
                cellTr.Font.Bold = false;
            }

            // 应用基础样式
            const baseStyle: CellStyle = params.cellStyle || {
                align: 'center',
                valign: 'middle'
            };

            if (isDefaultStyle) {
                // 三线表默认样式：清除边框，设置上下粗线和表头细线
                const cellBorders = await cell.Borders;
                // 清除所有边框
                for (let i = 1; i <= 4; i++) {
                    cellBorders.Item(i).Visible = false;
                }

                if (r === 0) {
                    // 第一行顶线（粗）
                    const top = cellBorders.Item(1); // ppBorderTop
                    top.Visible = true;
                    top.Weight = 2.25;
                    top.ForeColor.RGB = 0;
                    top.DashStyle = 1;
                }

                // 标题下方的线：设置第一行底线或第二行顶线
                if (r === 0 && rowCount > 1) {
                    const bottom = cellBorders.Item(3); // ppBorderBottom
                    bottom.Visible = true;
                    bottom.Weight = 0.75;
                    bottom.ForeColor.RGB = 0;
                    bottom.DashStyle = 1;
                }
                if (r === 1) {
                    const top = cellBorders.Item(1); // ppBorderTop
                    top.Visible = true;
                    top.Weight = 0.75;
                    top.ForeColor.RGB = 0;
                    top.DashStyle = 1;
                }

                if (r === rowCount - 1) {
                    // 最后一行底线（粗）
                    const bottom = cellBorders.Item(3); // ppBorderBottom
                    bottom.Visible = true;
                    bottom.Weight = 2.25;
                    bottom.ForeColor.RGB = 0;
                    bottom.DashStyle = 1;
                }
                // 默认文字颜色黑，背景透明
                if (!baseStyle.color) baseStyle.color = '#000000';
                if (!baseStyle.background) baseStyle.background = '#FFFFFF';
            }

            await applyCellStyle(cell, baseStyle);
        }
    }

    // 2. 应用特定单元格样式（覆盖基础样式）
    if (params.cells) {
        for (const [key, cellStyle] of Object.entries(params.cells)) {
            const [rStr, cStr] = key.split(",");
            const r = parseInt(rStr, 10);
            const c = parseInt(cStr, 10);
            const cell = await table.Cell(r + 1, c + 1);
            if ((cellStyle as any).text !== undefined) {
                const cellTr = await cell.Shape.TextFrame.TextRange;
                cellTr.Text = (cellStyle as any).text;
            }
            await applyCellStyle(cell, cellStyle);
        }
    }

    // 列宽
    if (params.columns) {
        for (let c = 0; c < params.columns.length; c++) {
            const colCfg = params.columns[c];
            if (colCfg?.width) {
                const col = table.Columns.Item(c + 1);
                col.Width = colCfg.width * INCH_TO_POINTS;
            }
        }
    }

    // 行高
    if (params.rows) {
        for (let r = 0; r < params.rows.length; r++) {
            const rowCfg = params.rows[r];
            if (rowCfg?.height) {
                const row = table.Rows.Item(r + 1);
                row.Height = rowCfg.height * INCH_TO_POINTS;
            }
        }
    }

    // 合并单元格
    if (params.merges) {
        for (const merge of params.merges) {
            const cell = await table.Cell(merge.row + 1, merge.col + 1);
            const endCell = await table.Cell(merge.row + merge.rowSpan, merge.col + merge.colSpan);
            await cell.Merge(endCell);
        }
    }

    return await readShapeInfo(shape);
}

/**
 * 更新表格内容和样式
 * 对应 ISlideService.update_table
 */
export async function update_table(
    slideId: string,
    shapeId: string,
    options: FriendlyTableUpdateOptions
): Promise<ShapeInfo> {
    const slide = await getSlideById(slideId);
    const shape = await getShapeById(slide, shapeId);
    const table = await shape.Table;

    // 替换全部数据
    if (options.data) {
        for (let r = 0; r < options.data.length; r++) {
            for (let c = 0; c < options.data[r].length; c++) {
                const cell = await table.Cell(r + 1, c + 1);
                if (!cell) {
                    continue;
                }
                const cellTr = await cell.Shape.TextFrame.TextRange;
                cellTr.Text = options.data[r][c] ?? "";
            }
        }
    }

    // 全局样式（基础样式）
    if (options.cellStyle) {
        const rowCount = await table.Rows.Count;
        const colCount = await table.Columns.Count;
        for (let r = 1; r <= rowCount; r++) {
            for (let c = 1; c <= colCount; c++) {
                const cell = await table.Cell(r, c);
                await applyCellStyle(cell, options.cellStyle);
            }
        }
    }

    // 更新单元格（覆盖基础样式）
    if (options.cells) {
        for (const [key, cellStyle] of Object.entries(options.cells)) {
            const [rStr, cStr] = key.split(",");
            const r = parseInt(rStr, 10);
            const c = parseInt(cStr, 10);
            const cell = await table.Cell(r + 1, c + 1);
            if (cellStyle.text !== undefined) {
                const cellTr = await cell.Shape.TextFrame.TextRange;
                cellTr.Text = cellStyle.text;
            }
            await applyCellStyle(cell, cellStyle);
        }
    }

    // 更新布局
    if (options.layout) {
        if (options.layout.left !== undefined) shape.Left = options.layout.left * INCH_TO_POINTS;
        if (options.layout.top !== undefined) shape.Top = options.layout.top * INCH_TO_POINTS;
        if (options.layout.width !== undefined) shape.Width = options.layout.width * INCH_TO_POINTS;
        if (options.layout.height !== undefined) shape.Height = options.layout.height * INCH_TO_POINTS;
    }

    return await readShapeInfo(shape);
}

/**
 * 获取表格的详细样式信息
 */
export async function get_table_style(
    slideId: string,
    shapeId: string
): Promise<{
    tableBackground?: string;
    rowCount: number;
    colCount: number;
    cells: Record<string, CellStyle>;
}> {
    const slide = await getSlideById(slideId);
    const shape = await getShapeById(slide, shapeId);
    const table = await shape.Table;

    const rowCount = await table.Rows.Count;
    const colCount = await table.Columns.Count;

    // 表格整体背景
    let tableBackground = "none";
    const shapeFill = await shape.Fill;

    if (await shapeFill.Visible) {
        tableBackground = colorIntToHex(await shapeFill.ForeColor.RGB);
    }

    const cells: Record<string, CellStyle> = {};

    for (let r = 1; r <= rowCount; r++) {
        for (let c = 1; c <= colCount; c++) {
            const cell = await table.Cell(r, c);
            const cellShape = await cell.Shape;
            const tf = await cellShape.TextFrame;
            const tr = await tf.TextRange;
            const font = await tr.Font;

            const style: CellStyle = {};

            // 字体信息
            style.fontName = await font.Name;
            style.fontSize = await font.Size;
            style.bold = font.Bold == -1;
            style.italic = font.Italic == -1;
            style.color = colorIntToHex(font.Color.RGB);

            // 对齐方式
            const pf = await tr.ParagraphFormat;
            const alignValue = await pf.Alignment;
            const alignMap: Record<number, any> = { 1: 'left', 2: 'center', 3: 'right', 4: 'justify' };
            style.align = alignMap[alignValue] || 'left';

            // 垂直对齐
            const valignValue = await tf.VerticalAnchor;
            const valignMap: Record<number, any> = { 2: 'top', 3: 'middle', 4: 'bottom' };
            style.valign = valignMap[valignValue] || 'middle';

            // 背景色
            const fill = await cellShape.Fill;

            if (await fill.Visible) {
                style.background = colorIntToHex(await fill.ForeColor.RGB);
            } else {
                style.background = 'none';
            }

            // 边框信息（取底边作为示例，或组合成字符串）
            const borders = await cell.Borders;
            const bottomBorder = await borders.Item(3);
            if (await bottomBorder.Visible) {
                const bColor = colorIntToHex(await bottomBorder.ForeColor.RGB);
                const bWeight = await bottomBorder.Weight;
                style.border = `${bWeight} solid ${bColor}`;
            }

            cells[`${r - 1},${c - 1}`] = style;
        }
    }

    return {
        tableBackground,
        rowCount,
        colCount,
        cells
    };
}


/**
 * 应用单元格样式（内部工具）
 */
async function applyCellStyle(cell: any, style: CellStyle): Promise<void> {
    try {
        const cellShape = await cell.Shape;
        const tf = await cellShape.TextFrame;
        const tr = await tf.TextRange;
        const font = await tr.Font;
        if (style.fontName !== undefined) font.Name = style.fontName;
        if (style.bold !== undefined) font.Bold = style.bold;
        if (style.italic !== undefined) font.Italic = style.italic;
        if (style.fontSize !== undefined) font.Size = style.fontSize;
        if (style.color) font.Color.RGB = hexToColorInt(style.color);
        if (style.align) {
            const alignMap: Record<string, number> = { left: 1, center: 2, right: 3 };
            const pf = await tr.ParagraphFormat;
            pf.Alignment = alignMap[style.align] ?? 1;
        }
        // if (style.background) {
        //     const fill = await cellShape.Fill;
        //     fill.Solid();
        //     fill.ForeColor.RGB = hexToColorInt(style.background);
        //     fill.Transparency = 0;
        // } else {
        //     const fill = await cellShape.Fill;
        //     fill.Transparency = 1;
        // }

        if (style.background !== undefined) {
            const fill = await cellShape.Fill;
            console.log(fill.Type)
            if (style.background === 'none' || style.background === 'transparent') {
                fill.Visible = 0;
            } else {
                fill.Visible = -1;
                fill.Solid();
                // fill.Type = 1;
                fill.ForeColor.RGB = hexToColorInt(style.background);
                fill.Transparency = 0;
            }
            console.log(fill.Type)
        }
        if (style.valign) {
            const valignMap: Record<string, number> = {
                top: 2,    // ppAlignTop
                middle: 3, // ppAlignMiddle
                bottom: 4, // ppAlignBottom
            };
            tf.VerticalAnchor = valignMap[style.valign] ?? 3;
        }
        if (style.border) {
            const border = style.border;
            const [widthStr, styleStr, colorStr] = border.split(" ");
            const width = parseFloat(widthStr);
            const borderStyle = styleStr;
            const color = colorStr;
            const cellBorders = await cell.Borders;
            const ppBorderBottom = 3;
            const ppBorderTop = 1;
            const ppBorderLeft = 2;
            const ppBorderRight = 4;
            let dashStyle = 1;
            if (borderStyle == 'dash') {
                dashStyle = 4;
            } else if (borderStyle == 'dot') {
                dashStyle = 5;
            }

            cellBorders.Item(ppBorderBottom).ForeColor.RGB = hexToColorInt(color);
            cellBorders.Item(ppBorderBottom).DashStyle = dashStyle;
            cellBorders.Item(ppBorderBottom).Weight = width;

            cellBorders.Item(ppBorderTop).ForeColor.RGB = hexToColorInt(color);
            cellBorders.Item(ppBorderTop).DashStyle = dashStyle;
            cellBorders.Item(ppBorderTop).Weight = width;

            cellBorders.Item(ppBorderLeft).ForeColor.RGB = hexToColorInt(color);
            cellBorders.Item(ppBorderLeft).DashStyle = dashStyle;
            cellBorders.Item(ppBorderLeft).Weight = width;

            cellBorders.Item(ppBorderRight).ForeColor.RGB = hexToColorInt(color);
            cellBorders.Item(ppBorderRight).DashStyle = dashStyle;
            cellBorders.Item(ppBorderRight).Weight = width;

        }
    } catch (e) {
        console.warn("applyCellStyle 失败:", e);
    }
}

/**
 * 应用主题（主色、字体）
 * 对应 ISlideService.apply_theme
 *
 * WPS JS API 无直接 apply_theme 接口，此处通过遍历形状应用颜色和字体模拟
 */
export async function apply_theme(params: {
    slideIds?: string[];
    primaryColor?: string;
    fontFamily?: string;
}): Promise<{ affected: number }> {
    const app = getApp();
    const presentation = await app.ActivePresentation;
    const slides = await presentation.Slides;
    const count = await slides.Count;

    const targetIds = new Set(params.slideIds);
    let affected = 0;

    for (let i = 1; i <= count; i++) {
        const slide = await slides.Item(i);
        const slideId = await slide.SlideID;

        if (params.slideIds && !targetIds.has(String(slideId))) {
            continue;
        }

        const shapes = await slide.Shapes;
        const shapeCount = await shapes.Count;
        for (let j = 1; j <= shapeCount; j++) {
            try {
                const shape = await shapes.Item(j);
                const tf = await shape.TextFrame;
                const tr = await tf.TextRange;
                const font = await tr.Font;
                if (params.fontFamily)
                    font.Name = params.fontFamily;
                if (params.primaryColor) {
                    font.Color.RGB = hexToColorInt(params.primaryColor);
                }
            } catch (_) {
                // 跳过无文本框的形状
            }
        }
        affected++;
    }

    return { affected };
}