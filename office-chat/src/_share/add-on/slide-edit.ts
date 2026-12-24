/// <reference types="office-js" />
import image from 'chat-list/utils/image';

/**
 * Conversion utility: 1 inch = 72 points
 */
const INCH_TO_POINTS = 72;

import { CellStyle, ColumnConfig, FriendlyTableOptions, FriendlyTableUpdateOptions, ShapeInfo, ShapeParams, ShapeStyle, SlideInfo, TextStyleParams } from "chat-list/types/api/slide";

function detectLayout(width: number, height: number): string {
    const ratio = width / height;

    // Standard ratios (tolerance ±0.01)
    if (Math.abs(ratio - 16 / 9) < 0.01) return 'LAYOUT_16x9';   // 914.4 x 514.35 pt
    if (Math.abs(ratio - 16 / 10) < 0.01) return 'LAYOUT_16x10';  // 960 x 600 pt
    if (Math.abs(ratio - 4 / 3) < 0.01) return 'LAYOUT_4x3';      // 720 x 540 pt

    // "Widescreen" in older PPT (13.33 x 7.5 inch = 960 x 540 pt)
    if (Math.abs(width - 960) < 1 && Math.abs(height - 540) < 1) return 'LAYOUT_WIDE';

    return `LAYOUT_CUSTOM_${Math.round(width)}x${Math.round(height)}`;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * PowerPointApi 1.8 才引入表格 API（addTable/getTable/TableCell）和 PageSetup。
 * 旧版宿主（如 Office 2024 永久版，最高支持 1.5）不支持，运行时检测能力，
 * 避免抛出难以理解的 "属性未加载/不可用" 错误。
 */
function supportsTableApi(): boolean {
    try {
        return !!Office.context?.requirements?.isSetSupported?.('PowerPointApi', '1.8');
    } catch {
        return false;
    }
}

const TABLE_API_ERROR = "Table operations are not supported in the current Office version (requires PowerPointApi 1.8; Office 2024 perpetual only supports up to 1.5). Please use a Microsoft 365 subscription.";

/**
 * 1. Observation Tools
 */

/**
 * Get an overview of all slides in the presentation.
 */
export async function get_slides_overview(): Promise<{
    layout: string;
    width: string;
    height: string;
    slides: SlideInfo[]
}> {
    return await PowerPoint.run(async (context) => {
        const presentation = context.presentation;

        // PageSetup 需要 PowerPointApi 1.8，旧版宿主（如 PowerPoint 2024 永久版）
        // 不支持，加载/读取会抛错，因此回退到默认宽屏尺寸
        let width = 960, height = 540; // 默认 13.33" × 7.5" 宽屏（pt）
        try {
            const pageSetup = presentation.pageSetup;
            pageSetup.load("slideWidth");
            pageSetup.load("slideHeight");
            await context.sync();
            width = pageSetup.slideWidth;
            height = pageSetup.slideHeight;
        } catch {
            console.warn('[get_slides_overview] PageSetup not available, using default slide size');
        }

        const slides = presentation.slides;
        slides.load("items");
        const selectedSlides = presentation.getSelectedSlides();
        selectedSlides.load("items");
        await context.sync();

        const selectedIds = new Set(selectedSlides.items.map(s => s.id));
        const layout = detectLayout(width, height);

        const slideInfos: SlideInfo[] = [];
        for (let i = 0; i < slides.items.length; i++) {
            const slide = slides.items[i];
            slide.load(["id"]);
            await context.sync();

            const texts = await extractTextsFromSlide(slide, context);
            // const title = texts.length > 0 ? texts[0].substring(0, 100) : "";

            slideInfos.push({
                slideId: slide.id,
                num: i + 1,
                // title: title || "Slide " + (i + 1),
                texts: texts,
                selected: selectedIds.has(slide.id)
            });
        }

        return {
            layout,
            width: `${width / INCH_TO_POINTS}in`,
            height: `${height / INCH_TO_POINTS}in`,
            slides: slideInfos
        };
    });
}

/**
 * Get detailed information about a specific slide, including its shapes.
 */
export async function get_slide_detail(slideId: string): Promise<SlideInfo> {
    if (typeof OfficeExtension !== 'undefined' && OfficeExtension.config) {
        OfficeExtension.config.extendedErrorLogging = true;
    }
    console.log('[get_slide_detail] start', slideId);
    if (!slideId) {
        console.error('[get_slide_detail] slideId is empty');
        throw new Error("slideId is required");
    }
    return await PowerPoint.run(async (context) => {
        console.log('[get_slide_detail] fetching slide');
        const presentation = context.presentation;
        const slide = presentation.slides.getItem(slideId);
        slide.load(["id", 'shapes']);
        const shapes = slide.shapes;
        shapes.load("items");
        try {
            await context.sync();
        } catch (e) {
            console.error('[get_slide_detail] sync error after loading slide/shapes', e);
            console.log('[get_slide_detail] sync error after loading slide/shapes', JSON.stringify(e));
            throw e;
        }
        console.log('[get_slide_detail] slide loaded', slide.id);

        // PageSetup 需要 PowerPointApi 1.8，旧版宿主不支持时回退默认尺寸
        let width = 960, height = 540;
        try {
            const pageSetup = presentation.pageSetup;
            pageSetup.load("slideWidth");
            pageSetup.load("slideHeight");
            await context.sync();
            width = pageSetup.slideWidth;
            height = pageSetup.slideHeight;
        } catch {
            console.warn('[get_slide_detail] PageSetup not available, using default slide size');
        }

        const shapeInfos: ShapeInfo[] = [];
        // Batch load shape properties
        console.log('[get_slide_detail] loading shape properties, count:', shapes.items.length);
        for (const shape of shapes.items) {
            shape.load(["id", "name", "type", "left", "top", "width", "height"]);
            // textFrame/textRange/text might fail for some shapes, load it separately or check type
        }
        await context.sync();
        console.log('[get_slide_detail] shapes properties loaded');

        for (const shape of shapes.items) {
            let text = "";
            let table: string[][] | undefined = undefined;
            const style: ShapeStyle = {};
            try {
                // Not all shapes have text frames. Geometric shapes and some others do.
                if (shape.type !== PowerPoint.ShapeType.image && shape.type !== PowerPoint.ShapeType.group && shape.type !== PowerPoint.ShapeType.table) {
                    shape.load("textFrame/hasText");
                    await context.sync();
                    if (shape.textFrame && shape.textFrame.hasText) {
                        shape.textFrame.textRange.load(["text", "font/name", "font/color", "font/bold", "font/italic", "font/underline", "font/size", "paragraphFormat/horizontalAlignment"]);
                        await context.sync();
                        text = shape.textFrame.textRange.text;
                        console.log('[get_slide_detail] shape.textFrame.textRange.font.name', shape.textFrame.textRange.font.name);
                        console.log('[get_slide_detail] shape.textFrame.textRange.font.color', shape.textFrame.textRange.font.color);
                        console.log('[get_slide_detail] shape.textFrame.textRange.font.bold', shape.textFrame.textRange.font.bold);
                        console.log('[get_slide_detail] shape.textFrame.textRange.font.italic', shape.textFrame.textRange.font.italic);
                        console.log('[get_slide_detail] shape.textFrame.textRange.font.underline', shape.textFrame.textRange.font.underline);
                        console.log('[get_slide_detail] shape.textFrame.textRange.font.size', shape.textFrame.textRange.font.size);
                        console.log('[get_slide_detail] shape.textFrame.textRange.paragraphFormat.alignment', shape.textFrame.textRange.paragraphFormat.horizontalAlignment);
                        if (style.font === undefined) {
                            style.font = {};
                        }
                        if (shape.textFrame.textRange.font.name) {
                            style.font.name = shape.textFrame.textRange.font.name;
                        }
                        if (shape.textFrame.textRange.font.color) {
                            style.font.color = shape.textFrame.textRange.font.color;
                        }
                        if (shape.textFrame.textRange.font.bold) {
                            style.font.bold = shape.textFrame.textRange.font.bold;
                        }
                        if (shape.textFrame.textRange.font.italic) {
                            style.font.italic = shape.textFrame.textRange.font.italic;
                        }
                        if (shape.textFrame.textRange.font.underline !== 'None') {
                            style.font.underline = true //shape.textFrame.textRange.font.underline;
                        }
                        if (shape.textFrame.textRange.font.size) {
                            style.font.size = shape.textFrame.textRange.font.size;
                        }
                        if (shape.textFrame.textRange.paragraphFormat.horizontalAlignment) {
                            switch (shape.textFrame.textRange.paragraphFormat.horizontalAlignment) {
                                case PowerPoint.ParagraphHorizontalAlignment.left:
                                    style.align = "left";
                                    break;
                                case PowerPoint.ParagraphHorizontalAlignment.center:
                                    style.align = "center";
                                    break;
                                case PowerPoint.ParagraphHorizontalAlignment.right:
                                    style.align = "right";
                                    break;
                                case PowerPoint.ParagraphHorizontalAlignment.justify:
                                    style.align = "justify";
                                    break;
                            }
                        }
                    }
                } else if (shape.type === PowerPoint.ShapeType.table) {
                    try {
                        // 表格 API 需要 PowerPointApi 1.8，旧版宿主上 getTable 会抛错，降级为纯形状信息
                        if (supportsTableApi()) {
                            const pptTable = shape.getTable() as PowerPoint.Table;
                            pptTable.load("rowCount, columnCount");
                            await context.sync();

                            const cells: { cell: PowerPoint.TableCell; row: number; col: number }[] = [];
                            for (let row = 0; row < pptTable.rowCount; row++) {
                                for (let col = 0; col < pptTable.columnCount; col++) {
                                    const cell = pptTable.getCellOrNullObject(row, col);
                                    cell.load("text");
                                    cells.push({ cell, row, col });
                                }
                            }
                            await context.sync();

                            const tableData: string[][] = [];
                            for (let row = 0; row < pptTable.rowCount; row++) {
                                tableData.push(new Array(pptTable.columnCount).fill(''));
                            }

                            for (const { cell, row, col } of cells) {
                                if (!cell.isNullObject && cell.text) {
                                    const cleanText = cell.text.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
                                    tableData[row][col] = cleanText;
                                }
                            }
                            table = tableData;

                            // Generate markdown text for table
                            const markdownRows: string[] = [];
                            for (let row = 0; row < pptTable.rowCount; row++) {
                                const cellTexts = tableData[row];
                                markdownRows.push(`| ${cellTexts.join(' | ')} |`);
                                if (row === 0) {
                                    markdownRows.push(`| ${cellTexts.map(() => '---').join(' | ')} |`);
                                }
                            }
                            if (markdownRows.length > 0) {
                                text = markdownRows.join('\n');
                            }
                        }
                    } catch (tableError) {
                        console.warn('[get_slide_detail] failed to load table data', shape.id, tableError);
                    }
                }
            } catch (e) {
                console.warn('[get_slide_detail] failed to load text for shape', shape.id, e);
            }



            //fill
            shape.fill.load("foregroundColor");
            await context.sync();
            if (shape.fill.foregroundColor) {
                style.fillColor = shape.fill.foregroundColor;
            }

            //line
            shape.lineFormat.load("color");
            await context.sync();
            if (shape.lineFormat.color) {
                style.borderColor = shape.lineFormat.color;
            }
            shape.fill.load("transparency");
            await context.sync();
            if (shape.fill.transparency > 0) {
                style.opacity = Math.round((1 - shape.fill.transparency) * 100) / 100;
            } else {
                style.opacity = 1;
            }

            shapeInfos.push({
                shapeId: shape.id,
                type: shape.type.toString(),
                left: round2(shape.left / INCH_TO_POINTS),
                top: round2(shape.top / INCH_TO_POINTS),
                width: round2(shape.width / INCH_TO_POINTS),
                height: round2(shape.height / INCH_TO_POINTS),
                text: text || undefined,
                table,
                style
            });
        }

        // Find slide number
        const allSlides = context.presentation.slides;
        allSlides.load("items");
        await context.sync();
        const num = allSlides.items.findIndex(s => s.id === slideId) + 1;

        // const texts = await extractTextsFromSlide(slide, context);

        return {
            slideId: slide.id,
            num,
            shapes: shapeInfos,
            width: `${width / INCH_TO_POINTS}in`,
            height: `${height / INCH_TO_POINTS}in`,
            // texts,
        };
    });
}

/**
 * Get current selected slides and shapes.
 */
export async function get_selection(): Promise<{ slides: string[], shapes: string[], width?: string, height?: string }> {
    return await PowerPoint.run(async (context) => {
        const presentation = context.presentation;

        // PageSetup 需要 PowerPointApi 1.8，旧版宿主不支持时回退默认尺寸
        let width = 960, height = 540;
        try {
            const pageSetup = presentation.pageSetup;
            pageSetup.load("slideWidth");
            pageSetup.load("slideHeight");
            await context.sync();
            width = pageSetup.slideWidth;
            height = pageSetup.slideHeight;
        } catch {
            console.warn('[get_selection] PageSetup not available, using default slide size');
        }

        const selectedSlides = context.presentation.getSelectedSlides();
        const selectedShapes = context.presentation.getSelectedShapes();
        selectedSlides.load("items");
        selectedShapes.load("items");
        await context.sync();

        return {
            slides: selectedSlides.items.map(s => s.id),
            shapes: selectedShapes.items.map(s => s.id),
            width: `${width / INCH_TO_POINTS}in`,
            height: `${height / INCH_TO_POINTS}in`,
        };
    });
}

/**
 * 2. Slide Operations
 */

/**
 * Add a new slide.
 */
export async function add_slide(params: {
    afterSlideId?: string,
    layoutName?: string,
    duplicateFromId?: string
}): Promise<{ slideId: string, num: number }> {
    if (typeof OfficeExtension !== 'undefined' && OfficeExtension.config) {
        OfficeExtension.config.extendedErrorLogging = true;
    }
    console.log('[add_slide] start', params);
    return await PowerPoint.run(async (context) => {
        console.log('[add_slide] running in context', params);
        let newSlide: PowerPoint.Slide;
        let layoutId: string | undefined;
        const afterSlideId = params.afterSlideId;
        if (params.duplicateFromId) {
            console.log('[add_slide] duplicating from id:', params.duplicateFromId);
            const sourceSlide = context.presentation.slides.getItem(params.duplicateFromId);
            sourceSlide.layout.load("id");
            await context.sync();
            layoutId = sourceSlide.layout.id;
            console.log('[add_slide] source layout id:', layoutId);
        } else {
            // Try to use selected slide's layout (only for layout, not for position)
            const selectedSlides = context.presentation.getSelectedSlides();
            selectedSlides.load("items");
            await context.sync();

            if (selectedSlides.items.length > 0) {
                const targetSlide = selectedSlides.items[0];
                console.log('[add_slide] using selected slide layout');
                targetSlide.layout.load("id");
                await context.sync();
                layoutId = targetSlide.layout.id;
            } else {
                // Try to use last slide's layout
                const allSlides = context.presentation.slides;
                allSlides.load("items");
                await context.sync();

                if (allSlides.items.length > 0) {
                    const lastSlide = allSlides.items[allSlides.items.length - 1];
                    console.log('[add_slide] using last slide layout');
                    lastSlide.layout.load("id");
                    await context.sync();
                    layoutId = lastSlide.layout.id;
                } else {
                    console.log('[add_slide] no slides found, using default layout');
                }
            }
        }

        if (layoutId) {
            console.log('[add_slide] adding slide with layoutId:', layoutId);
            context.presentation.slides.add({
                layoutId: layoutId
            });
        } else {
            console.log('[add_slide] adding slide with default layout');
            context.presentation.slides.add();
        }
        await context.sync();

        // Get the newly added slide (usually at the end)
        const slidesAfterAdd = context.presentation.slides;
        slidesAfterAdd.load("items");
        await context.sync();
        newSlide = slidesAfterAdd.items[slidesAfterAdd.items.length - 1];
        newSlide.load("id");
        await context.sync();

        if (afterSlideId) {
            console.log('[add_slide] reordering after slide id:', afterSlideId);
            const prevIndex = slidesAfterAdd.items.findIndex(s => s.id === afterSlideId);
            if (prevIndex !== -1) {
                console.log('[add_slide] moving new slide to index:', prevIndex + 1);
                newSlide.moveTo(prevIndex + 1);
                await context.sync();
            } else {
                console.warn('[add_slide] afterSlideId not found in presentation');
            }
        }

        console.log('[add_slide] new slide ready, id:', newSlide.id);

        // Clear all built-in placeholder shapes (e.g., title, content placeholders)
        // from the newly created slide so it starts as a blank canvas.
        const shapes = newSlide.shapes;
        shapes.load("items");
        await context.sync();
        for (const shape of shapes.items) {
            shape.delete();
        }
        await context.sync();

        // Get final slide number
        const finalSlides = context.presentation.slides;
        finalSlides.load("items");
        await context.sync();
        const num = finalSlides.items.findIndex(s => s.id === newSlide.id) + 1;
        console.log('[add_slide] final slide num:', num);

        return { slideId: newSlide.id, num };
    });
}

/**
 * Delete a slide.
 */
export async function delete_slide(slideId: string): Promise<{ success: boolean }> {
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        slide.delete();
        await context.sync();
        return { success: true };
    });
}

/**
 * Clear all content (shapes) from a slide.
 * This removes all shapes on the slide while keeping the slide itself.
 */
export async function clear_slide(slideId: string): Promise<{ success: boolean }> {
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        const shapes = slide.shapes;
        shapes.load("items");
        await context.sync();

        for (const shape of shapes.items) {
            shape.delete();
        }
        await context.sync();

        return { success: true };
    });
}

/**
 * Reorder slides.
 */
export async function reorder_slides(slideIds: string[]): Promise<{ order: string[] }> {
    return await PowerPoint.run(async (context) => {
        for (let i = 0; i < slideIds.length; i++) {
            const slide = context.presentation.slides.getItem(slideIds[i]);
            slide.moveTo(i);
        }
        await context.sync();
        return { order: slideIds };
    });
}

/**
 * 3. Shape Operations
 */

/**
 * Add a new shape to a slide.
 */
// ─── 内部辅助 ────────────────────────────────────────────────────────────────

function toOptions(params: {
    left: number; top: number; width: number; height: number;
}) {
    return {
        left: params.left * INCH_TO_POINTS,
        top: params.top * INCH_TO_POINTS,
        width: params.width * INCH_TO_POINTS,
        height: params.height * INCH_TO_POINTS,
    };
}

function createShape(
    slide: PowerPoint.Slide,
    type: string,
    text: string | undefined,
    options: ReturnType<typeof toOptions>,
): PowerPoint.Shape {
    switch (type) {
        case "textbox":
            return slide.shapes.addTextBox(text ?? "", options);
        case "rectangle":
            return slide.shapes.addGeometricShape(PowerPoint.GeometricShapeType.rectangle, options);
        case "roundRectangle":
            return slide.shapes.addGeometricShape(PowerPoint.GeometricShapeType.roundRectangle, options);
        case "ellipse":
            return slide.shapes.addGeometricShape(PowerPoint.GeometricShapeType.ellipse, options);
        case "line":
            return slide.shapes.addLine(PowerPoint.ConnectorType.straight, options);
        default:
            return slide.shapes.addGeometricShape(PowerPoint.GeometricShapeType.rectangle, options);
    }
}

/** 填充色 + 透明度；textbox 不支持 opacity；line 不支持 fill */
function applyFill(shape: PowerPoint.Shape, style: ShapeStyle, isTextbox: boolean) {
    if (style.fillColor) {
        shape.fill.setSolidColor(style.fillColor);
    }
    if (!isTextbox && style.opacity !== undefined) {
        shape.fill.transparency = 1 - style.opacity;
    }
}

/** 边框；line 不支持 */
function applyBorder(shape: PowerPoint.Shape, style: ShapeStyle) {
    if (typeof style.borderWidth !== "number") {
        shape.lineFormat.weight = 0;
        shape.lineFormat.transparency = 1;
        return;
    }
    shape.lineFormat.weight = style.borderWidth;
    if(style.borderWidth === 0) {
        shape.lineFormat.transparency = 1;
        return;
    }
    if (style.borderColor) {
        shape.lineFormat.color = style.borderColor;
    }
    shape.lineFormat.dashStyle = style.borderStyle === "dash"
        ? PowerPoint.ShapeLineDashStyle.dash
        : PowerPoint.ShapeLineDashStyle.solid;
    if (style.opacity !== undefined) {
        shape.lineFormat.transparency = 1 - style.opacity;
    }
}

/** line 专用：透明度通过 lineFormat.transparency 控制 */
function applyLineStyle(shape: PowerPoint.Shape, style: ShapeStyle) {
    if (style.fillColor) {
        shape.fill.setSolidColor(style.fillColor);
    }
    if (style.opacity !== undefined) {
        shape.lineFormat.transparency = 1 - style.opacity;
    }
    if (style.borderWidth) {
        shape.lineFormat.weight = style.borderWidth;
    }
    if (style.borderColor) {
        shape.lineFormat.color = style.borderColor;
    }
    if (style.borderStyle) {
        shape.lineFormat.dashStyle = style.borderStyle === "dash"
            ? PowerPoint.ShapeLineDashStyle.dash
            : PowerPoint.ShapeLineDashStyle.solid;
    }
}
/** 文字样式；line 不支持 */
function applyTextStyle_(shape: PowerPoint.Shape, text: string | undefined, style: ShapeStyle) {
    if (text && (style.font || style.align)) {
        applyTextStyle(shape.textFrame.textRange, {
            font: style.font,
            align: style.align,
        });
    }
}

/**
 * Add a new shape to a slide.
 * @param slideId Slide id
 * @param params Shape parameters
 * @returns Shape info
 */
export async function add_shape(slideId: string, params: {
    type: "textbox" | "rectangle" | "ellipse" | "line" | "image" | "roundRectangle",
    left: number,
    top: number,
    width: number,
    height: number,
    text?: string,
    style?: ShapeStyle
}): Promise<ShapeInfo> {
    return PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        const options = toOptions(params);
        const shape = createShape(slide, params.type, params.text, options);
        const style = params.style ?? {};

        switch (params.type) {
            case "textbox":
                // 文字已在 addTextBox() 写入，只需应用文字样式；不支持 fill opacity 和 border
                applyTextStyle_(shape, params.text, style);
                break;

            case "line":
                // 支持 fill，透明度通过 lineFormat.transparency 控制
                applyLineStyle(shape, style);
                break;

            case "rectangle":
            case "ellipse":
            case "roundRectangle":
            case "image":
            default:
                // 块形状：支持全部样式
                if (params.text) {
                    shape.textFrame.textRange.text = params.text;
                }
                applyFill(shape, style, false);
                applyBorder(shape, style);
                applyTextStyle_(shape, params.text, style);
                break;
        }

        shape.load(["id", "type", "left", "top", "width", "height"]);
        await context.sync();

        return {
            shapeId: shape.id,
            type: shape.type.toString(),
            left: shape.left / INCH_TO_POINTS,
            top: shape.top / INCH_TO_POINTS,
            width: shape.width / INCH_TO_POINTS,
            height: shape.height / INCH_TO_POINTS,
            text: params.text,
        };
    });
}

/**
 * Update shape properties.
 */
export async function update_shape(slideId: string, shapeId: string, params: Partial<ShapeParams>): Promise<ShapeInfo> {
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        const shape = slide.shapes.getItem(shapeId);
        shape.load("type");
        await context.sync();

        if (params.left !== undefined) shape.left = params.left * INCH_TO_POINTS;
        if (params.top !== undefined) shape.top = params.top * INCH_TO_POINTS;
        if (params.width !== undefined) shape.width = params.width * INCH_TO_POINTS;
        if (params.height !== undefined) shape.height = params.height * INCH_TO_POINTS;
        // if (params.rotation !== undefined) foundShape.rotation = params.rotation;

        const shapeType = shape.type as string;
        const isTextBox = shapeType === PowerPoint.ShapeType.textBox || shapeType === 'TextBox';
        const isLine = shapeType === PowerPoint.ShapeType.line || shapeType === 'Line';
        const isImage = shapeType === PowerPoint.ShapeType.image || shapeType === 'Image';
        const isGroup = shapeType === PowerPoint.ShapeType.group || shapeType === 'Group';
        const isTable = shapeType === PowerPoint.ShapeType.table || shapeType === 'Table';

        if (params.text !== undefined && !isLine && !isImage && !isGroup && !isTable) {
            shape.textFrame.textRange.text = params.text;
        }

        if (params.style) {
            if (isTextBox) {
                if (params.style.font || params.style.align) {
                    applyTextStyle(shape.textFrame.textRange, {
                        font: params.style.font,
                        align: params.style.align
                    });
                }
            } else if (isLine) {
                if (params.style.fillColor) {
                    shape.fill.setSolidColor(params.style.fillColor);
                }
                if (params.style.opacity !== undefined) {
                    shape.lineFormat.transparency = 1 - params.style.opacity;
                }

                if (typeof params.style.borderWidth === 'number') {
                    shape.lineFormat.weight = params.style.borderWidth;
                }
                if (params.style.borderColor) {
                    shape.lineFormat.color = params.style.borderColor;
                }
                if (params.style.borderStyle === 'dash') {
                    shape.lineFormat.dashStyle = PowerPoint.ShapeLineDashStyle.dash;
                } else if (params.style.borderStyle === 'solid') {
                    shape.lineFormat.dashStyle = PowerPoint.ShapeLineDashStyle.solid;
                } else if (params.style.borderStyle === 'none') {
                    shape.lineFormat.visible = false;
                }
            } else if (!isImage && !isGroup && !isTable) {
                if (params.style.fillColor) {
                    shape.fill.setSolidColor(params.style.fillColor);
                }
                if (params.style.opacity !== undefined) {
                    shape.fill.transparency = 1 - params.style.opacity;
                }

                if (typeof params.style.borderWidth === 'number') {
                    shape.lineFormat.weight = params.style.borderWidth;
                }
                if (params.style.borderColor) {
                    shape.lineFormat.color = params.style.borderColor;
                }
                if (params.style.borderStyle === 'dash') {
                    shape.lineFormat.dashStyle = PowerPoint.ShapeLineDashStyle.dash;
                } else if (params.style.borderStyle === 'solid') {
                    shape.lineFormat.dashStyle = PowerPoint.ShapeLineDashStyle.solid;
                } else if (params.style.borderStyle === 'none') {
                    shape.lineFormat.visible = false;
                }

                if (params.style.font || params.style.align) {
                    applyTextStyle(shape.textFrame.textRange, {
                        font: params.style.font,
                        align: params.style.align
                    });
                }
            }
        }

        shape.load(["id", "type", "left", "top", "width", "height"]);
        await context.sync();

        return {
            shapeId: shape.id,
            type: shape.type.toString(),
            left: shape.left / INCH_TO_POINTS,
            top: shape.top / INCH_TO_POINTS,
            width: shape.width / INCH_TO_POINTS,
            height: shape.height / INCH_TO_POINTS,
        };
    });
}

/**
 * Delete a shape.
 */
export async function delete_shape(slideId: string, shapeId: string): Promise<{ success: boolean }> {
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        const shape = slide.shapes.getItem(shapeId);
        if (shape) {
            shape.delete();
            await context.sync();
            return { success: true };
        }
        return { success: false };
    });
}


/**
 * 4. Text Operations
 */

export async function set_text(slideId: string, shapeId: string, text: string, style?: TextStyleParams): Promise<ShapeInfo> {
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        const shape = slide.shapes.getItem(shapeId);
        if (!shape) throw new Error("Shape not found");

        shape.textFrame.textRange.text = text;
        if (style) {
            applyTextStyle(shape.textFrame.textRange, style);
        }
        shape.load(["id", "type", "left", "top", "width", "height"]);
        await context.sync();

        return {
            shapeId: shape.id,
            type: shape.type.toString(),
            left: shape.left / INCH_TO_POINTS,
            top: shape.top / INCH_TO_POINTS,
            width: shape.width / INCH_TO_POINTS,
            height: shape.height / INCH_TO_POINTS,
            text
        };
    });
}

function applyTextStyle(range: PowerPoint.TextRange, params: TextStyleParams) {
    if (params.font) {
        if (params.font.name) range.font.name = params.font.name;
        if (params.font.size) range.font.size = params.font.size;
        if (params.font.bold !== undefined) range.font.bold = params.font.bold;
        if (params.font.italic !== undefined) range.font.italic = params.font.italic;
        if (params.font.color) range.font.color = params.font.color;
        if (params.font.underline !== undefined) {
            range.font.underline = params.font.underline ? PowerPoint.ShapeFontUnderlineStyle.single : PowerPoint.ShapeFontUnderlineStyle.none;
        }
    }

    if (params.align) {
        switch (params.align) {
            case "left": range.paragraphFormat.horizontalAlignment = PowerPoint.ParagraphHorizontalAlignment.left; break;
            case "center": range.paragraphFormat.horizontalAlignment = PowerPoint.ParagraphHorizontalAlignment.center; break;
            case "right": range.paragraphFormat.horizontalAlignment = PowerPoint.ParagraphHorizontalAlignment.right; break;
            case "justify": range.paragraphFormat.horizontalAlignment = PowerPoint.ParagraphHorizontalAlignment.justify; break;
        }
    }

}


export async function set_text_style(slideId: string, shapeId: string, params: TextStyleParams): Promise<ShapeInfo> {
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        const shape = slide.shapes.getItem(shapeId);
        if (!shape) throw new Error("Shape not found");

        let range = shape.textFrame.textRange;

        if (params.paragraphIndex !== undefined) {
            // Note: Office JS doesn't have a direct "paragraphs" collection on textRange in PowerPoint yet?
            // Actually it has.
        }

        applyTextStyle(range, params);

        await context.sync();
        shape.load(["id", "type", "left", "top", "width", "height"]);
        await context.sync();

        return {
            shapeId: shape.id,
            type: shape.type.toString(),
            left: shape.left / INCH_TO_POINTS,
            top: shape.top / INCH_TO_POINTS,
            width: shape.width / INCH_TO_POINTS,
            height: shape.height / INCH_TO_POINTS,
        };
    });
}

export async function find_replace_text(params: {
    find: string,
    replace: string,
    slideIds?: string[],
    matchCase?: boolean
}): Promise<{ replacedCount: number }> {
    return await PowerPoint.run(async (context) => {
        const slides = context.presentation.slides;
        slides.load("items");
        await context.sync();

        let count = 0;
        const targetSlideIds = params.slideIds || slides.items.map(s => s.id);

        for (const slide of slides.items) {
            if (!targetSlideIds.includes(slide.id)) continue;

            const shapes = slide.shapes;
            shapes.load("items");
            await context.sync();

            for (const shape of shapes.items) {
                if (shape.textFrame) {
                    const textRange = shape.textFrame.textRange;
                    textRange.load("text");
                    await context.sync();

                    const oldText = textRange.text;
                    const newText = oldText.split(params.find).join(params.replace);
                    if (oldText !== newText) {
                        textRange.text = newText;
                        count++;
                    }
                }
            }
        }

        await context.sync();
        return { replacedCount: count };
    });
}

/**
 * 5. Style & Layout
 */

export async function set_shape_style(slideId: string, shapeId: string, params: {
    fillColor?: string,
    fillType?: "solid" | "none" | "transparent",
    borderColor?: string,
    borderWidth?: number,
    borderStyle?: "solid" | "dashed" | "none",
    shadow?: boolean,
    opacity?: number
}): Promise<ShapeInfo> {
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        const shape = slide.shapes.getItem(shapeId);
        if (!shape) throw new Error("Shape not found");

        if (params.fillColor) shape.fill.setSolidColor(params.fillColor);
        if (params.fillType === "none") shape.fill.clear();
        if (params.opacity !== undefined) shape.fill.transparency = 1 - params.opacity;

        if (params.borderColor) shape.lineFormat.color = params.borderColor;
        if (params.borderWidth) shape.lineFormat.weight = params.borderWidth;
        if (params.borderStyle) {
            switch (params.borderStyle) {
                case "solid": shape.lineFormat.dashStyle = PowerPoint.ShapeLineDashStyle.solid; break;
                case "dashed": shape.lineFormat.dashStyle = PowerPoint.ShapeLineDashStyle.dash; break;
                case "none": shape.lineFormat.visible = false; break;
            }
        }

        await context.sync();
        shape.load(["id", "type", "left", "top", "width", "height"]);
        await context.sync();

        return {
            shapeId: shape.id,
            type: shape.type.toString(),
            left: shape.left / INCH_TO_POINTS,
            top: shape.top / INCH_TO_POINTS,
            width: shape.width / INCH_TO_POINTS,
            height: shape.height / INCH_TO_POINTS,
        };
    });
}

export async function set_shape_geometry(slideId: string, shapeId: string, params: {
    left?: number,
    top?: number,
    width?: number,
    height?: number,
    // rotation?: number
}): Promise<ShapeInfo> {
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        const shape = slide.shapes.getItem(shapeId);
        if (!shape) throw new Error("Shape not found");

        if (params.left !== undefined) shape.left = params.left * INCH_TO_POINTS;
        if (params.top !== undefined) shape.top = params.top * INCH_TO_POINTS;
        if (params.width !== undefined) shape.width = params.width * INCH_TO_POINTS;
        if (params.height !== undefined) shape.height = params.height * INCH_TO_POINTS;
        // if (params.rotation !== undefined) shape.rotation = params.rotation;

        await context.sync();
        shape.load(["id", "type", "left", "top", "width", "height"]);
        await context.sync();

        return {
            shapeId: shape.id,
            type: shape.type.toString(),
            left: shape.left / INCH_TO_POINTS,
            top: shape.top / INCH_TO_POINTS,
            width: shape.width / INCH_TO_POINTS,
            height: shape.height / INCH_TO_POINTS,
        };
    });
}

export async function set_slide_background(slideId: string, params: {
    type: "color" | "image" | "none",
    color?: string,
    imageBase64?: string,
    transparency?: number
}): Promise<{ slideId: string }> {
    return await PowerPoint.run(async (context) => {
        // slide.background 是 PowerPointApi 1.8+ 的 API，旧版宿主（如 Office 2024 永久版）不支持
        if (!supportsTableApi()) {
            throw new Error("Setting the slide background is not supported in the current Office version (requires PowerPointApi 1.8). Please use a Microsoft 365 subscription.");
        }
        const slide = context.presentation.slides.getItem(slideId);

        if (params.type === "color" && params.color) {
            slide.background.fill.setSolidFill({
                color: params.color,
                transparency: params.transparency ?? 0,
            });
        } else if (params.type === "none") {
            slide.background.fill.setSolidFill({
                color: "#ffffff",
                transparency: 0,
            });
        } else if (params.type === "image" && params.imageBase64) {
            slide.background.fill.setPictureOrTextureFill({
                imageBase64: params.imageBase64,
                transparency: params.transparency ?? 0,
            });
        }

        await context.sync();
        return { slideId };
    });
}

/**
 * 6. Media & Advanced
 */

export async function insert_image(slideId: string, params: {
    base64?: string,
    url?: string,
    left: number,
    top: number,
    width: number,
    height: number,
    altText?: string
}): Promise<ShapeInfo> {
    return new Promise((resolve, reject) => {
        // Office.js handles image insertion via setSelectedDataAsync
        // We first need to select the target slide
        PowerPoint.run(async (context) => {
            const slide = context.presentation.slides.getItem(slideId);
            context.presentation.setSelectedSlides([slideId]);
            await context.sync();
            let imageData = '';

            if (params.base64) {
                imageData = params.base64.replace(/^data:image\/\w+;base64,/, "")
            } else if (params.url) {
                const tarData = await image.get(params.url);
                if (tarData) {
                    imageData = tarData.replace(/^data:image\/\w+;base64,/, "")
                } else {
                    imageData = params.url
                }
            }

            if (!imageData) {
                reject(new Error("No image data provided"));
                return;
            }

            Office.context.document.setSelectedDataAsync(
                imageData,
                {
                    coercionType: Office.CoercionType.Image,
                    imageLeft: params.left * INCH_TO_POINTS,
                    imageTop: params.top * INCH_TO_POINTS,
                    imageWidth: params.width * INCH_TO_POINTS,
                    imageHeight: params.height * INCH_TO_POINTS
                },
                async (asyncResult) => {
                    if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                        // After insertion, we need to find the newly created shape to return its info
                        // Usually it's the last shape or selected shape
                        await PowerPoint.run(async (ctx) => {
                            const selectedShapes = ctx.presentation.getSelectedShapes();
                            selectedShapes.load("items");
                            await ctx.sync();

                            if (selectedShapes.items.length > 0) {
                                const shape = selectedShapes.items[0];
                                shape.load(["id", "type", "left", "top", "width", "height"]);
                                await ctx.sync();
                                resolve({
                                    shapeId: shape.id,
                                    type: "image",
                                    left: shape.left / INCH_TO_POINTS,
                                    top: shape.top / INCH_TO_POINTS,
                                    width: shape.width / INCH_TO_POINTS,
                                    height: shape.height / INCH_TO_POINTS,
                                });
                            } else {
                                resolve({
                                    shapeId: "unknown",
                                    type: "image",
                                    left: params.left,
                                    top: params.top,
                                    width: params.width,
                                    height: params.height
                                });
                            }
                        });
                    } else {
                        reject(new Error(asyncResult.error.message));
                    }
                }
            );
        }).catch(reject);
    });
}

export async function add_table(slideId: string, options: FriendlyTableOptions): Promise<ShapeInfo> {
    if (typeof OfficeExtension !== 'undefined' && OfficeExtension.config) {
        OfficeExtension.config.extendedErrorLogging = true;
    }
    if (!supportsTableApi()) {
        throw new Error(TABLE_API_ERROR);
    }
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId);
        let { data = [[""]], layout, theme, hasHeader = true, columns, rows, merges, cells, cellStyle } = options;
        const rowCount = data.length;
        const colCount = data[0]?.length ?? 0;

        // Fault tolerance for columns
        if (columns && columns.length > 0) {
            // Ensure columns count matches data columns count
            if (columns.length < colCount) {
                const lastCol = columns[columns.length - 1];
                for (let i = columns.length; i < colCount; i++) {
                    columns.push({ ...lastCol });
                }
            } else if (columns.length > colCount) {
                columns = columns.slice(0, colCount);
            }

            // If all columns have width, ensure layout width matches their sum
            const totalWidth = columns.reduce((sum, col) => sum + (col.width || 0), 0);
            if (totalWidth > 0) {
                if (!layout) {
                    layout = { width: totalWidth } as any;
                } else if (layout.width !== totalWidth) {
                    layout.width = totalWidth;
                }
            }
        }

        // Fault tolerance for rows
        if (rows && rows.length > 0) {
            // Ensure rows count matches data rows count
            if (rows.length < rowCount) {
                const lastRow = rows[rows.length - 1];
                for (let i = rows.length; i < rowCount; i++) {
                    rows.push({ ...lastRow });
                }
            } else if (rows.length > rowCount) {
                rows = rows.slice(0, rowCount);
            }

            // If all rows have height, ensure layout height matches their sum
            const totalHeight = rows.reduce((sum, row) => sum + (row.height || 0), 0);
            if (totalHeight > 0) {
                if (!layout) {
                    layout = { height: totalHeight } as any;
                } else if (layout.height !== totalHeight) {
                    layout.height = totalHeight;
                }
            }
        }

        // 主题映射
        const themeMap: Record<string, PowerPoint.TableStyle> = {
            default: PowerPoint.TableStyle.themedStyle1Accent1,
            light: PowerPoint.TableStyle.lightStyle1,
            medium: PowerPoint.TableStyle.mediumStyle1,
            dark: PowerPoint.TableStyle.darkStyle1,
            accent1: PowerPoint.TableStyle.themedStyle1Accent1,
            accent2: PowerPoint.TableStyle.themedStyle1Accent2,
            accent3: PowerPoint.TableStyle.themedStyle1Accent3,
            noStyle: PowerPoint.TableStyle.noStyleNoGrid,
            grid: PowerPoint.TableStyle.noStyleTableGrid,
        };

        const uniformCellProperties = convertToCellProperties(cellStyle || {}, false, columns, undefined, true);

        // 构建 specificCellProperties
        // 注意：根据测试反馈，addTable 里的 specificCellProperties 和 uniformCellProperties 里的 border 必须一致，否则报错。
        // 因此我们这里在 specificCellProperties 里不设置 border，创建后再单独应用。
        const specificCellProperties: PowerPoint.TableCellProperties[][] = data.map((row, r) =>
            row.map((_, c) => {
                const key = `${r},${c}` as const;
                const override = cells?.[key];
                const isHeader = hasHeader && r === 0;

                // 如果没有覆盖样式且不是表头，则返回空对象（使用统一样式）
                if (!override && !isHeader) {
                    return {};
                }

                const merged = { ...cellStyle, ...override };
                // 这里 includeBorders 传 false，避免 API 报错
                return convertToCellProperties(merged, isHeader, columns, c, false);
            })
        );

        // 构建 mergedAreas
        const mergedAreas = merges?.map(m => ({
            rowIndex: m.row, columnIndex: m.col,
            rowCount: m.rowSpan, columnCount: m.colSpan,
        }));
        console.log(uniformCellProperties)
        console.log(specificCellProperties)
        const shape = slide.shapes.addTable(rowCount, colCount, {
            values: data,
            style: themeMap[theme ?? "default"] as any,
            left: layout?.left ? layout.left * INCH_TO_POINTS : undefined,
            top: layout?.top ? layout.top * INCH_TO_POINTS : undefined,
            width: layout?.width ? layout.width * INCH_TO_POINTS : undefined,
            height: layout?.height ? layout.height * INCH_TO_POINTS : undefined,
            columns: columns?.map(c => ({ columnWidth: c?.width ? c.width * INCH_TO_POINTS : undefined })),
            rows: rows?.map(r => ({ rowHeight: r?.height ? r.height * INCH_TO_POINTS : undefined })),
            mergedAreas,
            uniformCellProperties,
            specificCellProperties,
        });

        // 针对有特殊边框设置的单元格，在创建后二次应用样式（绕过 addTable 的限制）
        const hasCustomBorders = cells && Object.values(cells).some(c => c.border);
        if (hasCustomBorders) {
            const table = shape.getTable();
            for (const [key, cellOverride] of Object.entries(cells!)) {
                if (cellOverride.border) {
                    const [r, c] = key.split(',').map(Number);
                    const cell = table.getCellOrNullObject(r, c);
                    cell.load(["isNullObject"])
                    await context.sync();
                    console.log(cell.isNullObject)
                    if (!cell.isNullObject) {
                        applyCellStyle(cell, { border: cellOverride.border });
                    }
                }
            }
        }

        shape.load(["id", "type", "left", "top", "width", "height"]);
        await context.sync();
        return {
            shapeId: shape.id,
            type: "table",
            left: shape.left / INCH_TO_POINTS,
            top: shape.top / INCH_TO_POINTS,
            width: shape.width / INCH_TO_POINTS,
            height: shape.height / INCH_TO_POINTS
        };
    });
}

export async function update_table(
    slideId: string,
    shapeId: string,
    options: FriendlyTableUpdateOptions
): Promise<ShapeInfo> {
    if (!supportsTableApi()) {
        throw new Error(TABLE_API_ERROR);
    }
    return await PowerPoint.run(async (context) => {
        const slide = context.presentation.slides.getItem(slideId)
        const shape = slide.shapes.getItem(shapeId)
        shape.load(["id", "type", "left", "top", "width", "height"])
        await context.sync()

        // ── 位置/尺寸 ──────────────────────────────────────────────
        const { layout } = options
        if (layout) {
            if (layout.left !== undefined) shape.left = layout.left * INCH_TO_POINTS
            if (layout.top !== undefined) shape.top = layout.top * INCH_TO_POINTS
            if (layout.width !== undefined) shape.width = layout.width * INCH_TO_POINTS
            if (layout.height !== undefined) shape.height = layout.height * INCH_TO_POINTS
        }

        // ── 单元格更新 ──────────────────────────────────────────────
        const { data, cells, cellStyle } = options
        const hasAnyCellUpdate = data || cells || cellStyle

        if (hasAnyCellUpdate) {
            const table = shape.getTable()
            table.load(["rowCount", "columnCount"])
            await context.sync()

            const { rowCount, columnCount } = table

            // 收集所有需要更新的 (r, c) 坐标
            const targets: Record<string, true> = {}

            if (data) {
                for (let r = 0; r < Math.min(data.length, rowCount); r++)
                    for (let c = 0; c < Math.min(data[r].length, columnCount); c++)
                        targets[`${r},${c}`] = true
            }
            if (cellStyle) {
                for (let r = 0; r < rowCount; r++)
                    for (let c = 0; c < columnCount; c++)
                        targets[`${r},${c}`] = true
            }
            if (cells) {
                for (const key of Object.keys(cells)) targets[key] = true
            }

            // 批量 load 所有目标格子（一次 sync）
            const cellMap: Record<string, PowerPoint.TableCell> = {}
            for (const key of Object.keys(targets)) {
                const [r, c] = key.split(",").map(Number)
                const cell = table.getCellOrNullObject(r, c)
                cell.load(["isNullObject"])
                cellMap[key] = cell
            }
            await context.sync()

            // 逐格写入（跳过合并区域的非主格子）
            for (const key of Object.keys(cellMap)) {
                const cell = cellMap[key]
                if (cell.isNullObject) continue   // 合并区域非左上角，跳过

                const [r, c] = key.split(",").map(Number)

                // 1. 文本：data 优先，其次 cells[key].text
                const textFromData = data?.[r]?.[c]
                const textFromCells = cells?.[key as `${number},${number}`]?.text
                const newText = textFromData ?? textFromCells
                if (newText !== undefined) cell.text = newText

                // 2. 样式：cellStyle（全局）+ cells[key]（局部覆盖）
                const override = cells?.[key as `${number},${number}`] ?? {}
                const merged = { ...cellStyle, ...override }

                applyCellStyle(cell, merged)
            }

            await context.sync()
        } else {
            await context.sync()
        }

        shape.load(["id", "left", "top", "width", "height"])
        await context.sync()

        return {
            shapeId: shape.id,
            type: "table",
            left: shape.left / INCH_TO_POINTS,
            top: shape.top / INCH_TO_POINTS,
            width: shape.width / INCH_TO_POINTS,
            height: shape.height / INCH_TO_POINTS,
        }
    })
}

function convertToCellProperties(style: CellStyle, isHeader: boolean, columns?: ColumnConfig[], c?: number, includeBorders = true): PowerPoint.TableCellProperties {
    const props: PowerPoint.TableCellProperties = {};

    if (style.bold !== undefined || isHeader) {
        props.font = { bold: style.bold ?? isHeader };
    }
    if (style.italic) props.font = { ...props.font, italic: true };
    if (style.fontSize) props.font = { ...props.font, size: style.fontSize };
    if (style.color) props.font = { ...props.font, color: style.color };
    if (style.background) props.fill = { color: style.background };

    if (style.align || (c !== undefined && columns?.[c]?.align)) {
        const a = style.align ?? (c !== undefined ? columns?.[c]?.align : undefined);
        if (a) {
            props.horizontalAlignment = { left: "Left", center: "Center", right: "Right" }[a] as any;
        }
    }
    if (style.valign) {
        props.verticalAlignment = { top: "Top", middle: "Middle", bottom: "Bottom" }[style.valign] as any;
    }
    if (style.padding !== undefined) {
        const p = Array.isArray(style.padding)
            ? style.padding
            : [style.padding, style.padding, style.padding, style.padding];
        props.margins = { top: p[0], right: p[1] ?? p[0], bottom: p[2] ?? p[0], left: p[3] ?? p[1] ?? p[0] };
    }

    if (includeBorders) {
        const borderParsed = parseBorderShorthand(style.border || "");
        const borderProps = {
            dashStyle: borderParsed.dashStyle,
            weight: borderParsed.weight,
            color: borderParsed.color,
            transparency: 1
        };

        props.borders = {
            left: borderProps,
            right: borderProps,
            top: borderProps,
            bottom: borderProps
        };
    }

    return props;
}

// ── 样式写入辅助（复用 add_table 的逻辑，但操作已存在的 TableCell） ──────

function applyCellStyle(cell: PowerPoint.TableCell, style: CellStyle): void {
    if (!style) return

    // 文字对齐
    if (style.align) {
        cell.horizontalAlignment = ({
            left: "Left",
            center: "Center",
            right: "Right",
        } as const)[style.align]
    }
    if (style.valign) {
        cell.verticalAlignment = ({
            top: "Top",
            middle: "Middle",
            bottom: "Bottom",
        } as const)[style.valign]
    }

    // fill
    if (style.background !== undefined) {
        cell.fill.setSolidColor(style.background)
    }

    // font（TableCell.font 是可写的 FontProperties 对象）
    const font = cell.font
    if (style.bold !== undefined) font.bold = style.bold
    if (style.italic !== undefined) font.italic = style.italic
    if (style.fontSize !== undefined) font.size = style.fontSize
    if (style.color !== undefined) font.color = style.color

    // borders（border 速记："weight style color"，如 "1 solid #CCCCCC"）
    if (style.border !== undefined) {
        const parsed = parseBorderShorthand(style.border)
        if (parsed) {
            const sides = [
                cell.borders.top,
                cell.borders.bottom,
                cell.borders.left,
                cell.borders.right,
            ] as PowerPoint.Border[]
            console.log(sides)

            for (const border of sides) {
                border.color = parsed.color
                border.weight = parsed.weight
                border.dashStyle = parsed.dashStyle
                border.transparency = 1;
            }
        }
    }

    // padding / margins
    if (style.padding !== undefined) {
        const p = Array.isArray(style.padding)
            ? style.padding
            : [style.padding, style.padding, style.padding, style.padding]
        cell.margins.top = p[0]
        cell.margins.right = p[1] ?? p[0]
        cell.margins.bottom = p[2] ?? p[0]
        cell.margins.left = p[3] ?? p[1] ?? p[0]
    }
}

// border 速记解析："1 solid #CCCCCC" → { weight, dashStyle, color }
function parseBorderShorthand(shorthand: string) {
    if (!shorthand) {
        return {
            weight: 1,
            dashStyle: PowerPoint.ShapeLineDashStyle.solid,
            color: "#94A3B8", // Default color
        };
    }
    const parts = shorthand.trim().split(/\s+/);
    const dashStyleMap: Record<string, PowerPoint.ShapeLineDashStyle> = {
        solid: PowerPoint.ShapeLineDashStyle.solid,
        dash: PowerPoint.ShapeLineDashStyle.dash,
        dashed: PowerPoint.ShapeLineDashStyle.dash,
        dot: PowerPoint.ShapeLineDashStyle.dashDot,
        dotted: PowerPoint.ShapeLineDashStyle.dashDot,
        none: PowerPoint.ShapeLineDashStyle.solid, // Handled by weight 0
    };

    let weight = 1;
    let style = 'solid';
    let color = '#94A3B8';

    for (const part of parts) {
        const lowerPart = part.toLowerCase();
        if (/^\d+(\.\d+)?(pt)?$/.test(lowerPart)) {
            weight = parseFloat(lowerPart);
        } else if (lowerPart.startsWith('#')) {
            color = part;
        } else if (dashStyleMap[lowerPart]) {
            style = lowerPart;
        }
    }

    if (style === 'none') {
        weight = 0;
    }

    return {
        weight: weight,
        dashStyle: dashStyleMap[style] ?? PowerPoint.ShapeLineDashStyle.solid,
        color: color,
    };
}

/**
 * 提取幻灯片中所有形状的文本内容
 */
async function extractTextsFromSlide(slide: PowerPoint.Slide, context: any): Promise<string[]> {
    console.log('[extractTextsFromSlide] start');
    const texts: string[] = [];

    // 加载幻灯片的形状
    slide.shapes.load(['items']);
    try {
        await context.sync();
    } catch (e) {
        console.error('[extractTextsFromSlide] error loading shapes', e);
        return [];
    }
    console.log('[extractTextsFromSlide] shapes loaded, count:', slide.shapes.items.length);

    // 预加载所有形状的类型和ID，避免在循环中 sync
    for (const shape of slide.shapes.items) {
        shape.load(['type', 'id']);
    }
    try {
        await context.sync();
    } catch (e) {
        console.error('[extractTextsFromSlide] error loading shape types', e);
        // 如果加载失败，尝试继续，但在循环中加载
    }

    for (let j = 0; j < slide.shapes.items.length; j++) {
        const shape = slide.shapes.items[j];

        try {
            // 检查形状类型，跳过不太可能包含文本的形状
            if (shape.type === PowerPoint.ShapeType.image) {
                continue;
            }

            // 对于组合形状，可能需要特殊处理（暂时跳过，避免复杂性）
            if (shape.type === PowerPoint.ShapeType.group) {
                continue;
            }

            // 处理表格类型（表格 API 需要 PowerPointApi 1.8，旧版宿主跳过）
            if (shape.type === PowerPoint.ShapeType.table && supportsTableApi()) {
                try {
                    const table = shape.getTable() as PowerPoint.Table;
                    table.load("rowCount, columnCount");
                    await context.sync();

                    // 批量收集所有 cell 并一次性 load
                    const cells: { cell: PowerPoint.TableCell; row: number; col: number }[] = [];
                    for (let row = 0; row < table.rowCount; row++) {
                        for (let col = 0; col < table.columnCount; col++) {
                            const cell = table.getCellOrNullObject(row, col);
                            cell.load("text");
                            cells.push({ cell, row, col });
                        }
                    }
                    await context.sync(); // 一次 sync 拿到所有 cell 数据

                    // 按行组织数据
                    const rowMap: Map<number, string[]> = new Map();
                    for (let row = 0; row < table.rowCount; row++) {
                        rowMap.set(row, new Array(table.columnCount).fill(''));
                    }

                    for (const { cell, row, col } of cells) {
                        if (!cell.isNullObject && cell.text) {
                            const cleanText = cell.text.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
                            rowMap.get(row)![col] = cleanText;
                        }
                    }

                    // 生成 markdown 表格
                    const markdownRows: string[] = [];
                    for (let row = 0; row < table.rowCount; row++) {
                        const cellTexts = rowMap.get(row)!;
                        markdownRows.push(`| ${cellTexts.join(' | ')} |`);
                        if (row === 0) {
                            markdownRows.push(`| ${cellTexts.map(() => '---').join(' | ')} |`);
                        }
                    }

                    if (markdownRows.length > 0) {
                        texts.push(markdownRows.join('\n'));
                    }
                } catch (tableError) {
                    console.error('[extractTextsFromSlide] error processing table', tableError);
                }
                continue;
            }
            // 处理普通包含文本的形状
            shape.load('textFrame/hasText');
            await context.sync();

            if (shape.textFrame && shape.textFrame.hasText) {
                shape.textFrame.textRange.load('text');
                await context.sync();
                if (shape.textFrame.textRange.text) {
                    texts.push(shape.textFrame.textRange.text.trim());
                }
            }
        } catch (err) {
            console.error(`[extractTextsFromSlide] Error processing shape ${j} (${shape.id}):`, err);
        }
    }

    return texts;
}

export async function apply_theme(params: {
    slideIds?: string[];
    primaryColor?: string;
    fontFamily?: string;
}): Promise<{ affected: number }> {
    const { slideIds, primaryColor, fontFamily } = params;

    return await PowerPoint.run(async (context) => {
        // 确定要处理哪些 slide
        const presentation = context.presentation;
        presentation.slides.load("items");
        await context.sync();

        const allSlides = presentation.slides.items;
        const targetSlides = slideIds && slideIds.length > 0
            ? allSlides.filter(s => slideIds.includes(s.id))
            : allSlides;

        // 批量 load 每个 slide 的 shapes
        for (const slide of targetSlides) {
            slide.shapes.load("items");
        }
        await context.sync();

        // 批量 load 每个 shape 的必要属性
        for (const slide of targetSlides) {
            for (const shape of slide.shapes.items) {
                shape.load(["type", "fill"]);
                // textFrame 只在有文字的 shape 上存在，先 load hasText
                shape.textFrame.load(["hasText", "textRange/font", "textRange/fill", "textRange/paragraphFormat"]);
            }
        }
        await context.sync();

        // 再 load textRange（仅 hasText 的 shape）
        for (const slide of targetSlides) {
            for (const shape of slide.shapes.items) {
                if (shape.textFrame.hasText) {
                    shape.textFrame.textRange.load("font");
                }
            }
        }
        await context.sync();

        // 写入
        let affected = 0;

        for (const slide of targetSlides) {
            for (const shape of slide.shapes.items) {
                let changed = false;

                // 1. 字体：覆盖 textRange 的 font.name
                if (fontFamily && shape.textFrame.hasText) {
                    shape.textFrame.textRange.font.name = fontFamily;
                    changed = true;
                }

                // 2. 主色：对几何形状的 fill 和文字颜色都应用
                if (primaryColor) {
                    // 形状填充色（仅 GeometricShape / Placeholder 这类有 fill 的）
                    try {
                        if (shape.type === PowerPoint.ShapeType.geometricShape ||
                            shape.type === PowerPoint.ShapeType.placeholder) {
                            shape.fill.setSolidColor(primaryColor);
                            changed = true;
                        }
                    } catch (_) {
                        // 部分 shape 类型不支持 fill，静默跳过
                    }
                }

                if (changed) affected++;
            }
        }

        await context.sync();
        return { affected };
    });
}