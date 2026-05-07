import { ITableOption } from "chat-list/types/api/sheet";
import { ISlideItem, PptStructure, Presentation, Slide } from "chat-list/types/api/slide";
import { generatePPT, generateSlides } from 'chat-list/service/slide'
import pptxgen from "pptxgenjs";

// Ensure `wps` is globally accessible
declare const wps: {
    EtApplication: () => typeof window.Application;
    FileSystem: any;
    ApiEvent: any;
};

export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph'
    position?: any
} = {
        type: 'html',
        position: ''
    }): Promise<void> => {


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


}

export const getSelectedText = async (): Promise<string> => {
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
    await PowerPoint.run(async function (context) {
        context.presentation.slides.add();
        await context.sync();
    })
}

let slideCount = 0;
export async function createPage(title: string, text: string, list?: string[], image?: { src: string, height?: number, width?: number }, notes?: string) {
    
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

    const texts: any = [];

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