import { ITableOption } from "chat-list/types/api/sheet";
import { ISlideItem } from "chat-list/types/api/slide";

export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph'
    position?: any
} = {
        type: 'html',
        position: ''
    }): Promise<void> => {
    await createPage('a', 'b', [], '');
    return
    // try {
    //     await PowerPoint.run(async (context) => {
    //         const slide = context.presentation.getSelectedSlides().getItemAt(0);
    //         const shapes = context.presentation.getSelectedShapes();
    //         shapes.load(['items'])
    //         await context.sync();
    //         const count = shapes.items.length;
    //         if (count > 0) {
    //             for (let i = 0; i < count; i++) {
    //                 const shape = shapes.getItemAt(i);
    //                 shape.textFrame.textRange.text = text;
    //             }
    //             await context.sync();
    //             return;
    //         }
    //         const textBox = slide.shapes.addTextBox(text);
    //         textBox.fill.setSolidColor("white");
    //         textBox.lineFormat.color = "black";
    //         textBox.lineFormat.weight = 1;
    //         textBox.lineFormat.dashStyle = PowerPoint.ShapeLineDashStyle.solid;
    //         await context.sync();
    //     });
    // } catch (error) {
    //     console.log("Error: " + error);
    // }
    // const type = options.type;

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
        theme = 'LIGHT_GREY',
    } = options;
    // console.log(values)
    // await PowerPoint.run(async (context) => {
    //     const slide = context.presentation.getSelectedSlides().getItemAt(0);
    //     const shapes = context.presentation.getSelectedShapes();
    //     // context.presentation.slides.items[0].shapes.
    // })

}

export const getSelectedText = async (): Promise<string> => {
    return new Promise((resolve, reject) => {
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, (asyncResult) => {
            if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                resolve(asyncResult.value as string)
                return asyncResult.value;
            } else {
                reject(asyncResult.error);
            }
        })
    })

    // const context = await PowerPoint.run(async (context) => context)
    // const range = context.presentation.getSelectedTextRange();

    // range.load(['text']);
    // await context.sync();
    // console.log(range.text)
    // return range.text;


}

export const getDocumentContent = async () => {
    return '';
}

export const registSelectEvent = async (callback: (text: string) => void) => {
    Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, function (eventArgs) {
        // 处理文档选择文本事件
        Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, function (result: any) {
            if (result.status === Office.AsyncResultStatus.Succeeded) {
                // console.log("Selected text: " + result.value);
                callback(result.value);
            } else {
                console.error("Error getting selected text: " + result.error.message);
            }
        });
    });
}

export const getSelectedImageInfo = (): Promise<{ title: string, description: string }> => {
    // return PowerPoint.run(async (context) => {
    //     const range = context.presentation.getSelectedShapes();
    //     await context.sync();

    //     const images = range.inlinePictures;
    //     await context.load(images);

    //     await context.sync();
    //     if (images.items.length > 0) {
    //         const image = images.items[0];
    //         image.load(['altTextTitle', 'altTextDescription']);
    //         await context.sync();
    //         return {
    //             title: image.altTextTitle,
    //             description: image.altTextDescription
    //         }
    //     }
    //     return null;
    // });

    // return new Promise((resolve, reject) => {
    //     Office.context.document.getSelectedDataAsync(Office.CoercionType.Image,
    //         (asyncResult) => {
    //             if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
    //                 console.log(asyncResult.value)
    //                 resolve(null);
    //             } else {
    //                 reject(asyncResult.error);
    //             }
    //         }
    //     );
    // })
    return null;
}

export function generateSlide(title: string, subTitle: string, list: ISlideItem[]) {
    return;
}
export async function createPage(title: string, text: string, list: string[], image: string) {

    // await PowerPoint.run(async function (context) {
    //     context.presentation.slides.add();
    //     await context.sync();
    //     context.presentation.slides.load(['items'])
    //     await context.sync();
    //     const items = context.presentation.slides.items;
    //     console.log(items.length)
    //     const slide = items[items.length - 1]
    //     slide.layout.load({
    //         $all: true,
    //     })
    //     await context.sync();
    //     console.log(slide.layout.name)
    //     console.log(slide.id)
    //     context.presentation.setSelectedSlides([slide.id])
    //     // slide.title.text = title;
    //     await context.sync();

    // });
    // return;
}


export function runScript(code: string) {
    eval(`(${code})()`);
}
