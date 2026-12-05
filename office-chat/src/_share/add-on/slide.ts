import { ITableOption } from "chat-list/types/api/sheet";
import { ISlideItem, PptStructure, Presentation, Slide, SlideElement } from "chat-list/types/api/slide";
import { generatePPT, generateSlides } from 'chat-list/service/slide'
import pptxgen from "pptxgenjs";

const doc = {
    selectedSlides: [],
    selectedText: ''
}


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

export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph' | 'svg'
    position?: any
} = {
        type: 'html',
        position: ''
    }): Promise<void> => {
    const { type = 'text', } = options;

    if (type == 'svg') {
        return new Promise((resolve, reject) => {
            Office.context.document.setSelectedDataAsync(
                text,
                {
                    coercionType: Office.CoercionType.XmlSvg,
                },
                (asyncResult) => {
                    if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                        resolve(null);
                    } else {
                        reject(asyncResult.error);
                    }
                }
            );
        })
    } else {
        return new Promise((resolve, reject) => {
            Office.context.document.setSelectedDataAsync(
                text,
                {
                    coercionType: Office.CoercionType.Text
                },
                (asyncResult) => {
                    if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                        resolve(null);
                    } else {
                        reject(asyncResult.error);
                    }
                }
            );
        })
    }
}

// 插入一个段落
// export const insertParagraph = async (text: string, position: Word.InsertLocation = Word.InsertLocation.after): Promise<void> => {
//     const context = await Word.run(async (context) => context);
//     const selection = context.document.getSelection();
//     const paragraph = selection.insertParagraph(text, position);
//     paragraph.font.bold = false;
//     return context.sync();
// }

// export const insertImage = async (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) => {
//     return await PowerPoint.run(async function (context) {
//         // 获取当前选定的范围
//         const slide = context.presentation.getSelectedSlides().getItemAt(0);

//         // 在选定范围中插入图片
//         const img = base64.split(',')[1];
//         const picture = range.insertInlinePictureFromBase64(img, Word.InsertLocation.replace);
//         picture.load(['altTextTitle', 'altTextDescription']);
//         await context.sync();
//         picture.altTextTitle = altTitle;
//         picture.altTextDescription = altDescription;
//         picture.width = width;
//         picture.height = height;

//         await context.sync();
//         return;
//     });
// }

export async function insertImage(base64Image: string) {
    // Call Office.js to insert the image into the document.
    // console.log(base64Image)
    // 获取base64编码的内容

    const base64 = base64Image.split(',')[1];
    return new Promise((resolve, reject) => {
        Office.context.document.setSelectedDataAsync(
            base64,
            {
                coercionType: Office.CoercionType.Image
            },
            (asyncResult) => {
                if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                    resolve(null);
                } else {
                    reject(asyncResult.error);
                }
            }
        );
    })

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
    } = options;
    console.log(values)
    console.log(options)

    if (!supportsTableApi()) {
        throw new Error(TABLE_API_ERROR);
    }

    return await PowerPoint.run(async (context) => {
        const selectedSlides = context.presentation.getSelectedSlides();
        selectedSlides.load("items");
        await context.sync();

        if (selectedSlides.items.length === 0) {
            throw new Error("No slide selected");
        }

        const slide = selectedSlides.items[0];
        const rowCount = values.length;
        const colCount = values[0]?.length ?? 0;

        if (rowCount === 0 || colCount === 0) {
            throw new Error("Table must have at least one row and one column");
        }

        const borderProps = {
            color: borderColor,
            weight: 1,
            dashStyle: PowerPoint.ShapeLineDashStyle.solid,
            transparency: 0,
        };

        const specificCellProperties: PowerPoint.TableCellProperties[][] = values.map((row, r) =>
            row.map(() => {
                const isHeader = r === 0;
                const isFooter = rowCount > 1 && r === rowCount - 1;
                const isEvenRow = r % 2 === 1;

                let fillColor: string;
                let fontColor: string;
                const bold = isHeader;

                if (isHeader) {
                    fillColor = headerRowColor;
                    fontColor = headerFontColor;
                } else if (isFooter) {
                    fillColor = footerRowColor;
                    fontColor = rowFontColor;
                } else if (isEvenRow) {
                    fillColor = secondRowColor;
                    fontColor = rowFontColor;
                } else {
                    fillColor = firstRowColor;
                    fontColor = rowFontColor;
                }

                return {
                    fill: { color: fillColor },
                    font: { color: fontColor, bold },
                    borders: {
                        left: borderProps,
                        right: borderProps,
                        top: borderProps,
                        bottom: borderProps,
                    },
                };
            })
        );

        const shape = slide.shapes.addTable(rowCount, colCount, {
            values,
            specificCellProperties,
        });

        shape.load(["id", "type", "left", "top", "width", "height"]);
        await context.sync();
    });
}

export const getSelectedText = async (): Promise<string> => {
    return new Promise((resolve, reject) => {
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, (asyncResult) => {
            if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                resolve(asyncResult.value as string)
                return asyncResult.value;
            } else {
                resolve('');
                // reject(asyncResult.error);
            }
        })
    })
}

export const getSelectedText2 = async (): Promise<string> => {
    return new Promise((resolve, reject) => {
        console.log('select-image')
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Image, (asyncResult) => {
            if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                resolve(asyncResult.value as string)
                console.log('image')
                console.log(asyncResult.value)
                return asyncResult.value;
            } else {
                resolve('');
                // reject(asyncResult.error);
            }
        })
    })
}


export const getDocumentContent = async () => {
    return '';
}

export const registSelectEvent = (callback: (text: string) => void) => {
    const handler = () => {
        if (callback) {
            callback('');
        }
    }
    Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, handler);

    // Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, async function (eventArgs) {
    //     // 处理文档选择文本事件
    //     // console.log(eventArgs)
    //     // const slides = await getSelectedSlides();
    //     // console.log(slides)
    //     // doc.selectedSlides = slides;
    //     // Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, function (result: any) {
    //     //     if (result.status === Office.AsyncResultStatus.Succeeded) {
    //     //         // console.log("Selected text: " + result.value);
    //     //         // console.log(result.value)
    //     //         doc.selectedText = result.value;
    //     //         console.log(doc)
    //     //         callback(result.value);
    //     //     } else {
    //     //         console.error("Error getting selected text: " + result.error.message);
    //     //     }
    //     // });
    //     if (callback) {
    //         callback('');
    //     }
    // });
    return () => {
        return Office.context.document.removeHandlerAsync(Office.EventType.DocumentSelectionChanged, {
            handler: handler
        });
    }
}

export async function getSelectedImageInfo() {
    return new Promise((resolve, reject) => {
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Image, (asyncResult) => {
            if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                resolve({
                    title: '',
                    description: '',
                    src: asyncResult.value,
                })
            } else {
                resolve(null);
                // reject(asyncResult.error);
            }
        })
    })
}


export async function generateSlide1(elements: Slide[]) {

    const result = await generateSlides(elements);

    await PowerPoint.run(async function (context) {

        context.presentation.slides.load(['items'])
        await context.sync();

        const items = context.presentation.slides.items;
        // console.log(items.length)
        let targetSlideId;
        if (items.length > 0) {
            const slide = items[items.length - 1]
            targetSlideId = slide.id;
        }

        context.presentation.insertSlidesFromBase64(result, {
            formatting: 'UseDestinationTheme',
            targetSlideId: targetSlideId
        });
        await context.sync();
    })
}

export async function generateSlide(elements: Slide[]) {

    const result = await generateSlides(elements);

    await PowerPoint.run(async function (context) {

        // 加载演示文稿的slides集合
        context.presentation.slides.load(['items']);
        await context.sync();

        const items = context.presentation.slides.items;
        let targetSlideId: string | undefined = undefined;

        try {
            // 尝试获取当前选中的slide
            const selectedSlides = context.presentation.getSelectedSlides();
            selectedSlides.load(['items']);
            await context.sync();

            if (selectedSlides.items.length > 0) {
                // 如果有选中的slide，使用第一个选中的slide作为目标
                targetSlideId = selectedSlides.items[0].id;
            } else if (items.length > 0) {
                // 如果没有选中的slide，使用最后一个slide作为后备选项
                targetSlideId = items[items.length - 1].id;
            }
        } catch (error) {
            // 如果获取选中slide失败，使用最后一个slide作为后备
            // console.warn('无法获取选中的slide，使用最后一个slide作为目标:', error);
            if (items.length > 0) {
                targetSlideId = items[items.length - 1].id;
            }
        }

        // 如果 targetSlideId 仍未赋值，则为其赋默认值（如第一个slide的id或空字符串）
        if (!targetSlideId && items.length > 0) {
            targetSlideId = items[0].id;
        }

        // 在目标slide后插入新的slides
        context.presentation.insertSlidesFromBase64(result, {
            formatting: 'UseDestinationTheme',
            targetSlideId: targetSlideId
        });

        await context.sync();

        context.presentation.slides.load(['items']);
        await context.sync();

        const targetIndex = context.presentation.slides.items.findIndex((slide) => slide.id == targetSlideId);

        const slide = context.presentation.slides.items[targetIndex + 1];

        context.presentation.setSelectedSlides([slide.id]);

        await context.sync();
    });
}

const sleep = async (seconds: number = 1) => {
    return new Promise((resolve) => {
        setTimeout(() => {
            resolve(null)
        }, seconds * 1000)
    })
}

export function generateSlide4(slidePages: Slide[]) {
    return PowerPoint.run(async (context) => {
        const presentation = context.presentation;
        // 获取演示文稿的尺寸 (PowerPoint标准尺寸)
        const width = 13.3; // PowerPoint标准宽度约10英寸
        const height = 7.5; // PowerPoint标准高度约7.5英寸
        const w = 13.3;
        const h = 7.5;
        const rate = width / w;
        const fontRate = 1;
        const slides = presentation.slides;
        slides.load("items");
        await context.sync();
        const tmp = slides.items[slides.items.length - 1];
        tmp.layout.load("id");
        await context.sync();
        for (const slidePage of slidePages) {
            // 添加新幻灯片
            presentation.slides.add({
                layoutId: tmp.layout.id

            });
            await context.sync();

            // 获取最后添加的幻灯片
            const slides = presentation.slides;
            slides.load("items");
            await context.sync();

            const slide = slides.items[slides.items.length - 1];
            presentation.setSelectedSlides([slide.id]);

            // 加载幻灯片的形状集合
            slide.shapes.load("items");

            await context.sync();

            // 删除幻灯片中的所有形状/元素
            slide.shapes.items.forEach(shape => {
                shape.delete();
            });
            // 设置背景颜色
            // if (slidePage.background && slidePage.background.color) {
            //     slide.background.fill.setSolidColor(slidePage.background.color);
            // }
            // slide.
            await context.sync();
            // 添加元素
            for (const element of slidePage.elements) {
                switch (element.type) {
                    case 'title':
                    case 'text':
                        await addTextElement(slide, element, rate, fontRate);
                        break;

                    case 'image':
                        await addImageElement(slide, element, rate);
                        break;

                    case 'shape':
                        await addShapeElement(slide, element, rate);
                        break;

                    // case 'table':
                    //     await addTableElement(slide, element, rate);
                    //     break;

                    // case 'chart':
                    //     await addChartElement(slide, element, rate);
                    //     break;
                }
            }

            // 添加备注
            // if (slidePage.notes) {
            //     slide.notes.setText(slidePage.notes);
            // }
        }

        await context.sync();
    });
}

async function addTextElement(slide: PowerPoint.Slide, element: SlideElement, rate: number, fontRate: number) {
    await PowerPoint.run(async (context) => {
        // 创建文本框
        const textBox = slide.shapes.addTextBox("", {
            left: element.position.x * rate * 72, // 转换为点数 (1英寸 = 72点)
            top: element.position.y * rate * 72,
            width: element.size.width * rate * 72,
            height: element.size.height * rate * 72
        });

        const textFrame = textBox.textFrame;

        if (Array.isArray(element.content)) {
            // 处理多段文本内容
            let fullText = "";
            element.content.forEach((block, index) => {
                fullText += block.text;
                // if (index < element.content.length - 1 && block.type === 'paragraph') {
                fullText += "\n";
                // }
            });

            textFrame.textRange.text = fullText;

            // 应用样式到每个文本块
            let currentPosition = 0;
            element.content.forEach((block) => {
                const blockRange = textFrame.textRange.getSubstring(
                    currentPosition,
                    block.text.length
                );

                if (block.style) {
                    if (block.style.fontSize) {
                        blockRange.font.size = block.style.fontSize * fontRate;
                    }
                    // if (block.style.color) {
                    //     blockRange.font.color = block.style.color;
                    // }
                    if (block.style.fontFamily) {
                        blockRange.font.name = block.style.fontFamily;
                    }
                    if (block.style.bold) {
                        blockRange.font.bold = true
                    }
                    if (block.style.italic) {
                        blockRange.font.italic = true
                    }
                }

                currentPosition += block.text.length;
                // if (block.type === 'paragraph' && currentPosition < fullText.length) {
                currentPosition += 1; // 换行符
                // }
            });
        } else {
            // 处理单一文本内容
            textFrame.textRange.text = element.content;

            if (element.style) {
                const textRange = textFrame.textRange;
                if (element.style.fontSize) {
                    textRange.font.size = element.style.fontSize * fontRate;
                }
                // if (element.style.color) {
                //     textRange.font.color = element.style.color;
                // }
                if (element.style.fontFamily) {
                    textRange.font.name = element.style.fontFamily;
                }
                if (element.style.bold) {
                    textRange.font.bold = true
                }
                if (element.style.italic) {
                    textRange.font.italic = true
                }
            }
        }

        // 设置填充颜色
        if (element.style && element.style.fill && element.style.fill.color) {
            textBox.fill.setSolidColor(element.style.fill.color);
        }

        // 设置垂直对齐
        if (element.style && element.style.valign) {
            const valign = element.style.valign.toLowerCase();
            if (valign === 'top') {
                textFrame.verticalAlignment = PowerPoint.TextVerticalAlignment.top;
            } else if (valign === 'middle') {
                textFrame.verticalAlignment = PowerPoint.TextVerticalAlignment.middle;
            } else if (valign === 'bottom') {
                textFrame.verticalAlignment = PowerPoint.TextVerticalAlignment.bottom;
            }
        }

        await context.sync();
    });
}

async function addImageElement(slide: PowerPoint.Slide, element: SlideElement, rate: number) {
    const base64 = element.src.split(',')[1];
    return new Promise((resolve, reject) => {
        Office.context.document.setSelectedDataAsync(
            base64,
            {
                coercionType: Office.CoercionType.Image,
                imageLeft: element.position.x * rate * 72,
                imageTop: element.position.y * rate * 72,
                imageWidth: element.size.width * rate * 72,
                imageHeight: element.size.height * rate * 72
            },
            (asyncResult) => {
                if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                    resolve(null);
                } else {
                    reject(asyncResult.error);
                }
            }
        );
    })
    // await PowerPoint.run(async (context) => {
    //     try {
    //         // 注意：Office JavaScript API需要图片的base64数据或URL
    //         const image = slide.shapes.addGeometricShape(PowerPoint.GeometricShapeType.rectangle, {
    //             base64ImageString: element.src, // 如果是base64数据
    //             // 或者使用 imageUrl: element.src 如果是URL
    //             left: element.position.x * rate * 72,
    //             top: element.position.y * rate * 72,
    //             width: element.size.width * rate * 72,
    //             height: element.size.height * rate * 72
    //         });

    //         await context.sync();


    //     } catch (error) {
    //         console.error("添加图片时出错:", error);
    //     }
    // });
}

async function addShapeElement(slide: PowerPoint.Slide, element: SlideElement, rate: number) {
    await PowerPoint.run(async (context) => {
        const shape = slide.shapes.addGeometricShape(PowerPoint.GeometricShapeType.roundRectangle, {
            left: element.position.x * rate * 72,
            top: element.position.y * rate * 72,
            width: element.size.width * rate * 72,
            height: element.size.height * rate * 72,
            rectRadius: element.style && element.style.rectRadius ? element.style.rectRadius * rate * 72 : 0
        });

        // 设置形状填充
        if (element.style && element.style.fill && element.style.fill.color) {
            const transparency = element.style.fill.transparency || 0;
            const opacity = (100 - transparency) / 100;
            shape.fill.setSolidColor(element.style.fill.color);
            shape.fill.transparency = transparency / 100;
        }

        // 设置边框透明
        shape.lineFormat.visible = false

        await context.sync();
    });
}

async function addTableElement(slide, element, rate) {
    await PowerPoint.run(async (context) => {
        // PowerPoint JavaScript API的表格创建较为复杂
        // 这里提供基本结构，具体实现需要根据element的表格数据结构调整
        if (element.rows && element.columns) {
            const table = slide.shapes.addTable(element.rows, element.columns, {
                left: element.position.x * rate * 72,
                top: element.position.y * rate * 72,
                width: element.size.width * rate * 72,
                height: element.size.height * rate * 72
            });

            // 填充表格数据（需要根据具体的数据结构实现）
            if (element.data) {
                for (let i = 0; i < element.data.length && i < element.rows; i++) {
                    for (let j = 0; j < element.data[i].length && j < element.columns; j++) {
                        table.rows.getItemAt(i).cells.getItemAt(j).body.text = element.data[i][j];
                    }
                }
            }

            await context.sync();
        }
    });
}

async function addChartElement(slide, element, rate) {
    await PowerPoint.run(async (context) => {
        // 对于图表，Office JavaScript API通常需要使用Excel数据
        // 或者将图表作为图片插入
        if (element.chartImage) {
            await addImageElement(slide, {
                ...element,
                src: element.chartImage,
                type: 'image'
            }, rate);
        }

        await context.sync();
    });
}

// 辅助函数：颜色格式转换
function convertColor(color) {
    // 如果需要，可以在这里添加颜色格式转换逻辑
    // 例如从十六进制转换为RGB等
    return color;
}

export const createNewSlide = async () => {
    await PowerPoint.run(async function (context) {
        context.presentation.slides.add();
        await context.sync();
    })
}

let slideCount = 0;
export async function createPage(title: string, text: string, list?: string[], image?: { src: string, height?: number, width?: number }, notes?: string) {
    // PowerPoint.run(async (context) => {
    //     // 新建一个演示文稿
    //     const presentation = context.presentation;

    //     // 指定要使用的布局
    //     const layout = PowerPoint.PresentationLayoutType.Title;
    //     // 在演示文稿中插入一张幻灯片，并指定布局
    //     const slide = presentation.slides.add(layout);

    //     // 在幻灯片中添加一些内容（示例：标题和文本框）
    //     slide.title = 'Hello PowerPoint!';
    //     slide.addText('This is a new slide created with PowerPoint JavaScript API.');

    //     // 执行 PowerPoint API 操作
    //     await context.sync();

    //     // 在当前 PowerPoint 中显示新创建的演示文稿
    //     presentation.presentation.show();
    // })
    //     .catch(error => {
    //         console.log(`Error: ${error}`);
    //         if (error instanceof OfficeExtension.Error) {
    //             console.log(`Debug info: ${JSON.stringify(error.debugInfo)}`);
    //         }
    //     });
    // await createNewSlide();
    // await PowerPoint.run(async function (context) {

    //     // const shapes = context.presentation.slides.getItemAt(0).shapes;

    //     // context.presentation.slides.load(['items'])
    //     // await context.sync();
    //     // console.log(context.presentation.slides.items.length)
    //     context.presentation.slides.add();
    //     context.presentation.slides.load(['items'])
    //     await context.sync();

    //     const items = context.presentation.slides.items;
    //     console.log(items.length)
    //     const slide = items[items.length - 1]
    //     slide.shapes.addGeometricShape()
    //     slide.layout.load({
    //         $all: true,
    //     })
    //     await context.sync();

    //     console.log(slide.layout.name)
    //     console.log(slide.layout.id)
    //     console.log(slide.id)
    //     // context.presentation.setSelectedSlides([])
    //     // context.presentation.
    //     // // slide.title.text = title;
    //     slide.shapes.load(['items'])
    //     await context.sync();
    //     // for (let i = 0; i < slide.shapes.items.length; i++) {
    //     //     const element = slide.shapes.items[i];
    //     //     // element.load('name')
    //     //     // await context.sync();
    //     //     console.log(element.name)
    //     //     // console.log(element)
    //     //     // element.textFrame.textRange.text = '1111'
    //     //     // console.log(element.name)

    //     // }
    //     // await context.sync();

    //     const element = slide.shapes.getItem()
    //     element.load(['name'])
    //     await context.sync();
    //     console.log(element.name)

    // });
    // return;
    let pptx = new pptxgen();

    let slide = pptx.addSlide({
        sectionTitle: title
    });
    let textWidth: any = 8;
    let isLeft;
    try {
        if (image && image.src) {
            if (slideCount++ % 2 == 0) {
                isLeft = true;
                slide.addImage({
                    x: 0,
                    y: 0,
                    w: '38%',
                    h: '100%',
                    path: image.src
                })
            } else {
                isLeft = false;
                slide.addImage({
                    x: '62%',
                    y: 0,
                    w: '38%',
                    h: '100%',
                    path: image.src,
                })
            }
        }
        if (image && image.src) {
            textWidth = '62%';
        }
    } catch (e) { }


    // if (slideCount++ % 2 == 0) {
    //     isLeft = true;

    //     slide.addShape('rect', {
    //         x: 0,
    //         y: 0,
    //         w: '38%',
    //         h: '100%',
    //         fill: {
    //             color: '000000'
    //         }
    //     })
    // } else {
    //     isLeft = false;

    //     slide.addShape('rect', {
    //         x: '62%',
    //         y: 0,
    //         w: '38%',
    //         h: '100%',
    //         fill: {
    //             color: '000000'
    //         }
    //     })
    // }

    // textWidth = '62%';

    const texts: any = [];
    // if (list) {
    //     slide.addText(text + '\n\n' + list.join('\n'), { objectName: 'Title 1', placeholder: '1', x: 1, y: 2, w: textWidth, h: 0.5, fontSize: 20, bullet: false });
    // } else if (text) {
    //     slide.addText(text, { objectName: 'Content', placeholder: '1', x: 1, y: 2, w: textWidth, h: 0.5, fontSize: 20, bullet: false });
    // }
    let x: any;
    if (isLeft) {
        x = '38%';
    } else {
        x = 0;
    }

    slide.addText(title, { placeholder: 'Title', x, y: 1, w: textWidth, h: 0.5, fontSize: 36, fill: null, align: "left" });

    if (text) {
        texts.push({
            text: text,
            options: {
                objectName: 'Content', placeholder: '1',
                // w: textWidth,
                h: 1,
                fontSize: 20, bullet: false, fit: 'resize'
            }
        })
    }
    if (list && list.length > 0) {
        texts.push({
            text: list?.join('\n'),
            options: {
                objectName: 'Content',
                placeholder: '1',
                // w: textWidth,
                h: 1,
                fontSize: 20, bullet: true, fit: 'resize'
            }
        })
    }

    slide.addText(texts, {
        x, y: 1, w: textWidth, fontSize: 20, h: '60%', fit: 'resize', valign: 'middle'
    });



    if (notes) {
        slide.addNotes(notes);
    }
    // pptx.writeFile({ fileName: "react-demo.pptx" });
    const result = await pptx.write({
        outputType: 'base64'
    }) as string;

    await PowerPoint.run(async function (context) {
        // context.presentation.slides.load(['items'])
        // await context.sync();
        // console.log(context.presentation.slides.items.length)
        // context.presentation.slides.add();
        context.presentation.slides.load(['items'])
        await context.sync();

        const items = context.presentation.slides.items;
        console.log(items.length)
        const slide = items[items.length - 1]
        context.presentation.insertSlidesFromBase64(result, {
            formatting: 'UseDestinationTheme',
            targetSlideId: slide.id
        });
        await context.sync();
    })
}

export async function createCover(title: string, subTitle: string) {
    let pptx = new pptxgen();

    let slide = pptx.addSlide({
        sectionTitle: title
    });

    slide.addText(title, { placeholder: 'Title', x: 1, y: 2, w: 8, h: 0.5, fontSize: 56, fill: null, align: "center" });

    slide.addText(subTitle, { placeholder: 'Sub Title', x: 1, y: 3, w: 8, h: 0.5, fontSize: 28, fill: null, align: "center" });

    // pptx.writeFile({ fileName: "react-demo.pptx" });
    const result = await pptx.write({
        outputType: 'base64'
    }) as string;

    await PowerPoint.run(async function (context) {
        // context.presentation.slides.load(['items'])
        // await context.sync();
        // console.log(context.presentation.slides.items.length)
        // context.presentation.slides.add();
        // context.presentation.slides.load(['items'])
        // await context.sync();

        // const items = context.presentation.slides.items;
        // console.log(items.length)
        // const slide = items[items.length - 1]
        context.presentation.insertSlidesFromBase64(result, {
            formatting: 'UseDestinationTheme'
        });
        await context.sync();
    })
}

export async function createEnd(endText: string) {

}
export function deselect() {
    // doc.selectedText = '';
}

export function runScript(code: string) {
    return eval(`(${code})()`);
}

// 提取幻灯片中所有形状的文本内容
async function extractTextsFromSlide(slide: any, context: any): Promise<string[]> {
    const texts: string[] = [];

    // 加载幻灯片的形状
    slide.shapes.load(['items']);
    await context.sync();

    // console.log(`幻灯片中的形状数量: ${slide.shapes.items.length}`);

    for (let j = 0; j < slide.shapes.items.length; j++) {
        const shape = slide.shapes.items[j];

        try {
            // 先加载形状类型
            shape.load(['type']);
            await context.sync();

            // console.log(`形状类型: ${shape.type}`);

            // 检查形状类型，跳过不太可能包含文本的形状
            if (shape.type === PowerPoint.ShapeType.image) {
                // console.log(`跳过形状类型: ${shape.type} (图片)`);
                continue;
            }

            // 对于组合形状，可能需要特殊处理（暂时跳过，避免复杂性）
            if (shape.type === PowerPoint.ShapeType.group) {
                // console.log(`跳过形状类型: ${shape.type} (组合形状，需要特殊处理)`);
                continue;
            }

            // 处理表格类型（表格 API 需要 PowerPointApi 1.8，旧版宿主跳过）
            if (shape.type === PowerPoint.ShapeType.table && supportsTableApi()) {
                try {
                    // console.log(`处理表格形状`);

                    // 使用新的API获取表格对象
                    const table = shape.getTable();
                    table.load("rowCount, columnCount");
                    await context.sync();

                    // console.log(`表格尺寸: ${table.rowCount}行 x ${table.columnCount}列`);

                    const markdownRows: string[] = [];
                    let isFirstRow = true;

                    // 遍历所有行和列
                    for (let row = 0; row < table.rowCount; row++) {
                        const cellTexts: string[] = [];

                        for (let col = 0; col < table.columnCount; col++) {
                            try {
                                // 使用新的API获取单元格
                                const cell = table.getCellOrNullObject(row, col);
                                cell.load("text");
                                await context.sync();

                                // 检查单元格是否存在（可能因为合并单元格而为null）
                                if (cell.isNullObject) {
                                    cellTexts.push('');
                                } else {
                                    const cellText = cell.text || '';
                                    // 清理文本中的换行符和多余空格，避免破坏Markdown格式
                                    const cleanText = cellText.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
                                    cellTexts.push(cleanText);
                                }
                            } catch (cellError) {
                                // console.log(`处理单元格 (${row}, ${col}) 时出错:`, cellError);
                                cellTexts.push('');
                            }
                        }

                        // 构建Markdown表格行
                        const markdownRow = `| ${cellTexts.join(' | ')} |`;
                        markdownRows.push(markdownRow);

                        // 如果是第一行，添加分隔符行
                        if (isFirstRow && cellTexts.length > 0) {
                            const separatorRow = `| ${cellTexts.map(() => '---').join(' | ')} |`;
                            markdownRows.push(separatorRow);
                            isFirstRow = false;
                        }
                    }

                    if (markdownRows.length > 0) {
                        const markdownTable = markdownRows.join('\n');
                        texts.push(markdownTable);
                        // console.log(`提取到表格Markdown: \n${markdownTable}`);
                    }
                } catch (tableError) {
                    // console.log(`处理表格时出错:`, tableError);
                    continue;
                }
            }
            // 处理其他形状类型（几何形状、线条、文本框等）
            else if (
                shape.type === PowerPoint.ShapeType.geometricShape ||
                shape.type === PowerPoint.ShapeType.line ||
                shape.type === PowerPoint.ShapeType.unsupported ||
                shape.type === "Placeholder" ||
                shape.type === "TextBox"
            ) {
                try {
                    shape.load(['textFrame']);
                    await context.sync();

                    // 检查形状是否有文本框
                    if (shape.textFrame) {
                        // 加载文本框属性
                        shape.textFrame.load(['hasText', 'textRange']);
                        await context.sync();

                        // 检查是否有文本
                        if (shape.textFrame.hasText) {
                            // 加载文本内容
                            shape.textFrame.textRange.load(['text']);
                            await context.sync();

                            const text = shape.textFrame.textRange.text;
                            if (text && text.trim().length > 0) {
                                texts.push(text.trim());
                                // console.log(`提取到文本: ${text.trim()}`);
                            }
                        }
                    }
                } catch (textFrameError) {
                    // 某些形状（如图片）可能没有textFrame属性，这是正常的
                    // console.log(`形状 ${shape.type} 没有文本框，跳过`);
                    continue;
                }
            } else {
                // console.log(`未知或不支持的形状类型: ${shape.type}`);
            }
        } catch (error) {
            // console.log(`处理形状时出错:`, error);
            // 继续处理下一个形状
            continue;
        }
    }

    return texts;
}

// 获取选中幻灯片的文本内容
export const getSelectedSlides = async (): Promise<{ id: string, num: number, texts: string[] }[]> => {
    return await PowerPoint.run(async context => {
        const presentation = context.presentation;

        // 获取所有幻灯片以计算编号
        const allSlides = presentation.slides;
        allSlides.load(["items"]);
        await context.sync();
        const allItems = allSlides.items;
        const ids = allItems.map(item => item.id);

        // 获取选中的幻灯片
        const selectedSlides = presentation.getSelectedSlides();
        selectedSlides.load(["items"]);
        await context.sync();

        const allTexts: { id: string, num: number, texts: string[] }[] = [];

        console.log(`选中的幻灯片数量: ${selectedSlides.items.length}`);

        for (let i = 0; i < selectedSlides.items.length; i++) {
            const slide = selectedSlides.items[i];
            const slideId = slide.id;

            // 使用提取函数获取幻灯片文本
            const texts = await extractTextsFromSlide(slide, context);

            // 计算幻灯片编号
            const slideNumber = ids.indexOf(slideId) + 1;

            allTexts.push({
                id: slideId,
                num: slideNumber,
                texts: texts
            });
        }

        console.log('提取结果:', allTexts);
        return allTexts;
    });
}

export const getSlides = async (isSelected: boolean = false) => {
    return await PowerPoint.run(async context => {
        const presentation = context.presentation;
        // let slides = presentation.slides.
        if (isSelected) {
            const slides = presentation.getSelectedSlides();
            slides.load(["items"]);
            await context.sync();
            return slides.items.map((item) => {
                return {
                    id: item.id
                }
            })
        } else {
            const slides = presentation.slides;
            slides.load(["items"]);
            await context.sync();
            return slides.items.map((item) => {
                return {
                    id: item.id
                }
            })
        }
        // return slides.items;
    });
}

export async function getSlidesText(id?: string): Promise<{ id: string, texts: string[] }[]> {
    return await PowerPoint.run(async context => {
        const presentation = context.presentation;

        if (id) {
            // 处理单个幻灯片的情况
            const slides = presentation.slides;
            const slide = slides.getItem(id);

            // 加载幻灯片的形状
            slide.load(['shapes']);
            await context.sync();

            slide.shapes.load(['items']);
            await context.sync();

            const texts = await extractTextsFromSlide(slide, context);

            return [{
                id,
                texts
            }];
        }

        // 处理所有幻灯片的情况
        const slides = presentation.slides;
        slides.load(['items']);
        await context.sync();

        const allTexts: { id: string, texts: string[] }[] = [];

        for (let i = 0; i < slides.items.length; i++) {
            const slide = slides.items[i];
            const slideId = slide.id;

            // 加载每个幻灯片的形状
            slide.shapes.load(['items']);
            await context.sync();

            const texts = await extractTextsFromSlide(slide, context);

            allTexts.push({
                id: slideId,
                texts
            });
        }

        console.log('所有幻灯片文本:', allTexts);
        return allTexts;
    });
}


export const setSpeakerNote = async (id: string) => {
    return;
}

export async function insertSlidesFromBase64(base64: string) {
    await PowerPoint.run(async function (context) {
        // 加载所有 slides 以获取最后一张的 id
        const slides = context.presentation.slides;
        slides.load("items");
        await context.sync();

        const lastSlide = slides.items[slides.items.length - 1];

        context.presentation.insertSlidesFromBase64(base64, {
            formatting: "UseDestinationTheme",
            targetSlideId: lastSlide.id,  // 插入到最后一张 slide 之后
        });

        await context.sync();
    });
}

export const openDialog = async (fullUrl: string, options: any = {}, callback?: (result: any) => void): Promise<void> => {
    const { height = 60, width = 30 } = options;
    let loginDialog: Office.Dialog;
    Office.context.ui.displayDialogAsync(fullUrl, { height, width }, function (result) {
        console.log("Dialog has initialized. Wiring up events");
        loginDialog = result.value;
        loginDialog.addEventHandler(Office.EventType.DialogMessageReceived, (event: {
            message: string;
            origin: string;
        }) => {

            loginDialog.close();
            if (callback) {
                callback(event.message);
            }
        });
    });
}



export const generatePresentation = async (presentation: Presentation) => {

    const result = await generatePPT(presentation);

    await PowerPoint.run(async function (context) {
        // context.presentation.slides.load(['items'])
        // await context.sync();
        // console.log(context.presentation.slides.items.length)
        // context.presentation.slides.add();
        context.presentation.slides.load(['items']);
        await context.sync();
        const items = context.presentation.slides.items;
        let targetSlideId;

        try {
            // 尝试获取当前选中的slide
            const selectedSlides = context.presentation.getSelectedSlides();
            selectedSlides.load(['items']);
            await context.sync();

            if (selectedSlides.items.length > 0) {
                // 如果有选中的slide，使用第一个选中的slide作为目标
                targetSlideId = selectedSlides.items[0].id;
            } else if (items.length > 0) {
                // 如果没有选中的slide，使用最后一个slide作为后备选项
                targetSlideId = items[items.length - 1].id;
            }
        } catch (error) {
            // 如果获取选中slide失败，使用最后一个slide作为后备
            console.warn('无法获取选中的slide，使用最后一个slide作为目标:', error);
            if (items.length > 0) {
                targetSlideId = items[items.length - 1].id;
            }
        }

        // 在目标slide后插入新的slides
        context.presentation.insertSlidesFromBase64(result, {
            formatting: 'UseDestinationTheme',
            targetSlideId: targetSlideId
        });

        await context.sync();
    })

}