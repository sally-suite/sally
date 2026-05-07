/// <reference types="wpp-jsapi-declare" />

import { CellStyle, FriendlyTableOptions, FriendlyTableUpdateOptions, ShapeInfo, ShapeParams, ShapeStyle, SlideInfo, TextStyleParams } from "chat-list/types/api/slide";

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
        if (style.borderStyle === "none") {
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
                // WPS LineStyle: msoLineDash = 2
                line.DashStyle = 2;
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
        left,
        top,
        width,
        height,
        text,
        table,
    };
}

// ===================== 蛇形命名接口实现 =====================

/**
 * 获取所有幻灯片概览
 * 对应 ISlideService.get_slides_overview
 */
export async function get_slides_overview(): Promise<{ slides: SlideInfo[] }> {
    const app = getApp();
    const presentation = await app.ActivePresentation;
    const slides = await presentation.Slides;
    const count = await slides.Count;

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
    return { slides: result };
}

/**
 * 获取单张幻灯片详情
 * 对应 ISlideService.get_slide_detail
 */
export async function get_slide_detail(slideId: string): Promise<SlideInfo> {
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
    };
}

/**
 * 获取当前选区（选中的幻灯片和形状 ID）
 * 对应 ISlideService.get_selection
 */
export async function get_selection(): Promise<{ slides: string[]; shapes: ShapeInfo[] }> {
    const app = getApp();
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

    return { slides: slideIds, shapes };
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
            params.left,
            params.top,
            params.width,
            params.height
        );
    } else if (params.type === "line") {
        shape = await shapes.AddLine(
            params.left,
            params.top,
            params.left + params.width,
            params.top + params.height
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
            params.left,
            params.top,
            params.width,
            params.height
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

    if (params.left !== undefined) await shape.Left(params.left);
    if (params.top !== undefined) await shape.Top(params.top);
    if (params.width !== undefined) await shape.Width(params.width);
    if (params.height !== undefined) await shape.Height(params.height);
    if (params.text !== undefined) {
        const tf = await shape.TextFrame;
        const tr = await tf.TextRange;
        await tr.Text(params.text);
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
    await tr.Text(text);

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
    let targetRange: any;
    if (params.paragraphIndex !== undefined) {
        const paragraphs = await tr.Paragraphs();
        const para = await paragraphs.Item(params.paragraphIndex + 1); // 转为 1-based
        if (params.runIndex !== undefined) {
            const runs = await para.Runs();
            targetRange = await runs.Item(params.runIndex + 1);
        } else {
            targetRange = para;
        }
    } else {
        targetRange = tr;
    }

    if (params.font) {
        const font = await targetRange.Font;
        if (params.font.name) await font.Name(params.font.name);
        if (params.font.size !== undefined) await font.Size(params.font.size);
        if (params.font.bold !== undefined) await font.Bold(params.font.bold ? -1 : 0);
        if (params.font.italic !== undefined) await font.Italic(params.font.italic ? -1 : 0);
        if (params.font.underline !== undefined) await font.Underline(params.font.underline ? 1 : 0);
        if (params.font.color) {
            await font.Color.RGB(hexToColorInt(params.font.color));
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
        await pf.Alignment(alignMap[params.align] ?? 1);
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
                    await tr.Text(newText);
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

    if (params.left !== undefined) await shape.Left(params.left);
    if (params.top !== undefined) await shape.Top(params.top);
    if (params.width !== undefined) await shape.Width(params.width);
    if (params.height !== undefined) await shape.Height(params.height);
    if (params.rotation !== undefined) await shape.Rotation(params.rotation);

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
        await fill.ForeColor.RGB(colorInt);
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
            params.left,
            params.top,
            params.width,
            params.height
        );
    } else if (params.base64) {
        // WPS WebOffice：通过 Presentation.InsertImageByBase64 方式（如可用）
        // 桌面版 WPS：暂不支持直接 base64 插图，需先保存为文件
        // 此处提供桌面版回退方案
        console.warn("insert_image: base64 模式在 WPS WebOffice 中建议先上传获取 URL，再用 url 模式");
        throw new Error("WPS JS API 不直接支持 base64 图片插入，请先上传获取 URL");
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
    const left = params.layout?.left ?? 50;
    const top = params.layout?.top ?? 100;
    const width = params.layout?.width ?? 600;
    const height = params.layout?.height ?? 200;

    // WPS AddTable(rows, cols, left, top, width, height)
    const shape = await shapes.AddTable(rowCount, colCount, left, top, width, height);
    const table = await shape.Table;

    // 填充数据
    for (let r = 0; r < rowCount; r++) {
        for (let c = 0; c < colCount; c++) {
            const cell = await table.Cell(r + 1, c + 1);
            const cellTf = await cell.Shape.TextFrame;
            const cellTr = await cellTf.TextRange;
            await cellTr.Text(data[r][c] ?? "");

            // 表头样式
            if (r === 0 && params.hasHeader !== false) {
                const font = await cellTr.Font;
                await font.Bold(-1);
            }

            // 单元格级样式
            const cellKey = `${r},${c}` as const;
            if (params.cells?.[cellKey]) {
                await applyCellStyle(cell, params.cells[cellKey]);
            } else if (params.cellStyle) {
                await applyCellStyle(cell, params.cellStyle);
            }
        }
    }

    // 列宽
    if (params.columns) {
        for (let c = 0; c < params.columns.length; c++) {
            const colCfg = params.columns[c];
            if (colCfg?.width) {
                const col = await table.Columns.Item(c + 1);
                await col.Width(colCfg.width);
            }
        }
    }

    // 行高
    if (params.rows) {
        for (let r = 0; r < params.rows.length; r++) {
            const rowCfg = params.rows[r];
            if (rowCfg?.height) {
                const row = await table.Rows.Item(r + 1);
                await row.Height(rowCfg.height);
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
                const cellTr = await cell.Shape.TextFrame.TextRange;
                await cellTr.Text(options.data[r][c] ?? "");
            }
        }
    }

    // 更新单元格
    if (options.cells) {
        for (const [key, cellStyle] of Object.entries(options.cells)) {
            const [rStr, cStr] = key.split(",");
            const r = parseInt(rStr, 10);
            const c = parseInt(cStr, 10);
            const cell = await table.Cell(r + 1, c + 1);
            if (cellStyle.text !== undefined) {
                const cellTr = await cell.Shape.TextFrame.TextRange;
                await cellTr.Text(cellStyle.text);
            }
            await applyCellStyle(cell, cellStyle);
        }
    }

    // 全局样式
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

    // 更新布局
    if (options.layout) {
        if (options.layout.left !== undefined) await shape.Left(options.layout.left);
        if (options.layout.top !== undefined) await shape.Top(options.layout.top);
        if (options.layout.width !== undefined) await shape.Width(options.layout.width);
        if (options.layout.height !== undefined) await shape.Height(options.layout.height);
    }

    return await readShapeInfo(shape);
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

        if (style.bold !== undefined) await font.Bold(style.bold ? -1 : 0);
        if (style.italic !== undefined) await font.Italic(style.italic ? -1 : 0);
        if (style.fontSize !== undefined) await font.Size(style.fontSize);
        if (style.color) await font.Color.RGB(hexToColorInt(style.color));
        if (style.align) {
            const alignMap: Record<string, number> = { left: 1, center: 2, right: 3 };
            const pf = await tr.ParagraphFormat;
            await pf.Alignment(alignMap[style.align] ?? 1);
        }
        if (style.background) {
            const fill = await cellShape.Fill;
            await fill.Solid();
            await fill.ForeColor.RGB(hexToColorInt(style.background));
        }
        if (style.valign) {
            const valignMap: Record<string, number> = {
                top: 1,    // ppAlignTop
                middle: 2, // ppAlignMiddle
                bottom: 3, // ppAlignBottom
            };
            await tf.TextRange.ParagraphFormat.Alignment(valignMap[style.valign] ?? 1);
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
                if (params.fontFamily) await font.Name(params.fontFamily);
                if (params.primaryColor) {
                    await font.Color.RGB(hexToColorInt(params.primaryColor));
                }
            } catch (_) {
                // 跳过无文本框的形状
            }
        }
        affected++;
    }

    return { affected };
}