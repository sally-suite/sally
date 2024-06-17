import { ISlideItem } from "chat-list/types/api/slide";
import pptxgen from "pptxgenjs";
let slideCount = 0;

interface ISlideOptions {
    outputType?: pptxgen.WRITE_OUTPUT_TYPE
    download?: boolean
}

export const generateSlides = async (elements: ISlideItem[], options: ISlideOptions = {
    outputType: 'base64',
    download: false
}): Promise<string | ArrayBuffer | Blob | Uint8Array> => {
    const { outputType = 'base64', download = false } = options;
    const pptx = new pptxgen();
    for (let i = 0; i < elements.length; i++) {
        const item = elements[i];
        const { type, title, subtitle, image, text, list, notes } = item;
        const slide = pptx.addSlide();

        if (type == 'cover') {
            slide.addText(title, { placeholder: 'Title', x: 1, y: 2, w: 8, h: 1, fontSize: 30, fill: null, align: "center" });
            slide.addText(subtitle, { placeholder: 'Sub Title', x: 1, y: 3, w: 8, h: 0.5, fontSize: 14, fill: null, align: "center" });
            continue;
        } else if (type === 'overview') {
            slide.addText(text, { placeholder: 'Content', x: 1, y: 1, w: 8, h: 0.5, fontSize: 20, fill: null, align: "left" });
            continue;
        } else if (type == 'end') {
            slide.addText(title, { placeholder: 'Title', x: 1, y: 1, w: 8, h: 0.5, fontSize: 30, fill: null, align: "center" });
            slide.addText(text, { placeholder: 'Content', x: 1, y: 2, w: 8, h: 0.5, fontSize: 15, fill: null, align: "center" });
            continue;
        }


        let textWidth: any = 8;
        let isLeft;

        try {
            if (image && image.src) {
                const rate = image.height / image.width;
                const y: any = rate > 0.8 ? 0 : (3 - ((3.8 * rate) / 2));
                const h: any = rate > 0.8 ? '100%' : (3.8 * rate);
                if (slideCount++ % 2 == 0) {
                    isLeft = true;
                    slide.addImage({
                        x: 0,
                        y,
                        w: 3.8,
                        h,
                        path: image.src
                    });
                } else {
                    isLeft = false;
                    slide.addImage({
                        x: '62%',
                        y,
                        w: 3.8,
                        h,
                        path: image.src
                    });
                }
            }
            if (image && image.src) {
                textWidth = '56%';
            }
        } catch (e) {
            console.log(e)
        }


        const texts: any = [];

        let x: any;
        if (isLeft) {
            x = '40%';
        } else {
            x = '7%';
        }

        slide.addText(title, { placeholder: 'Title', x, y: 1.1, w: textWidth, h: 1, fontSize: 30, fill: null, align: "left" });

        if (text) {
            texts.push({
                text: text,
                options: {
                    objectName: 'Content', placeholder: '1',
                    // w: textWidth,
                    h: 1,
                    fontSize: 15, bullet: false, fit: 'resize'
                }
            })
        }
        if (list && list.length > 0) {
            texts.push({
                text: [''].concat(list)?.join('\n'),
                options: {
                    objectName: 'Content',
                    placeholder: '1',
                    // w: textWidth,
                    h: 1,
                    fontSize: 15, bullet: true, fit: 'resize',
                }
            })
        }

        slide.addText(texts, {
            x, y: 2, w: textWidth, fontSize: 15, h: '60%', fit: 'resize', valign: 'top', align: 'left', lineSpacing: 25
        });


        if (notes) {
            slide.addNotes(notes);
        }


    }
    if (download) {
        const cover = elements.find((item) => item.type === 'cover') || { title: 'download_ppt' };
        pptx.writeFile({ fileName: `${cover.title}.pptx` });
    }
    const result = await pptx.write({
        outputType
    })

    return result;
}