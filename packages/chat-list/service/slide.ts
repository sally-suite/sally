/* eslint-disable prefer-const */
import { ISlideItem } from "chat-list/types/api/slide";
import pptxgen from "pptxgenjs";
let slideCount = 0;

interface ISlideOptions {
    outputType?: pptxgen.WRITE_OUTPUT_TYPE
    download?: boolean
}

// Helper function to convert Hex to HSL
function hexToHSL(hex: string) {
    const r = parseInt(hex.substring(1, 3), 16) / 255;
    const g = parseInt(hex.substring(3, 5), 16) / 255;
    const b = parseInt(hex.substring(5, 7), 16) / 255;

    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;

    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }
    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

// Helper function to convert HSL to Hex
function hslToHex(h: number, s: number, l: number) {
    s /= 100;
    l /= 100;

    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;

    if (0 <= h && h < 60) { r = c; g = x; b = 0; }
    else if (60 <= h && h < 120) { r = x; g = c; b = 0; }
    else if (120 <= h && h < 180) { r = 0; g = c; b = x; }
    else if (180 <= h && h < 240) { r = 0; g = x; b = c; }
    else if (240 <= h && h < 300) { r = x; g = 0; b = c; }
    else if (300 <= h && h < 360) { r = c; g = 0; b = x; }

    r = Math.round((r + m) * 255).toString(16).padStart(2, '0');
    g = Math.round((g + m) * 255).toString(16).padStart(2, '0');
    b = Math.round((b + m) * 255).toString(16).padStart(2, '0');

    return `#${r}${g}${b}`;
}

// Helper function to lighten the color by a certain amount
function lightenColor(themeColor: string, amount: number) {
    const [h, s, l] = hexToHSL(themeColor);
    const newL = Math.min(100, l + amount);  // Prevent lightness from exceeding 100
    return hslToHex(h, s, newL);
}
function saturateColor(hex: string, amount: number) {
    let num = parseInt(hex.slice(1), 16);
    let r = (num >> 16) + amount;
    let g = (num >> 8 & 0x00FF) + amount;
    let b = (num & 0x0000FF) + amount;

    return "#" + (
        0x1000000 +
        (r < 255 ? (r < 0 ? 0 : r) : 255) * 0x10000 +
        (g < 255 ? (g < 0 ? 0 : g) : 255) * 0x100 +
        (b < 255 ? (b < 0 ? 0 : b) : 255)
    ).toString(16).slice(1).toUpperCase();
}
function generateColorScheme(themeColor: string) {
    // 调整颜色亮度的辅助函数
    function adjustColorBrightness(hex: string, percent: number) {
        let num = parseInt(hex.slice(1), 16),
            amt = Math.round(2.55 * percent),
            R = (num >> 16) + amt,
            G = (num >> 8 & 0x00FF) + amt,
            B = (num & 0x0000FF) + amt;
        return "#" + (
            0x1000000 +
            (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 +
            (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 +
            (B < 255 ? (B < 1 ? 0 : B) : 255)
        ).toString(16).slice(1).toUpperCase();
    }

    // 背景色：主题色的较浅色版本
    const backgroundColor = adjustColorBrightness(themeColor, 60);

    // 字体颜色：如果背景是浅色，用深色字体；反之用浅色字体
    const fontColor = (parseInt(backgroundColor.slice(1), 16) > 0xAAAAAA) ? '#333333' : '#FFFFFF';

    // 辅助颜色：根据主题色生成的对比色或补色
    // const highlightColor = adjustColorBrightness(themeColor, -10); // 颜色加深30%
    const highlightColor = adjustColorBrightness(saturateColor(themeColor, 15), -10); // 饱和度增加15%，亮度降低10%

    // 返回生成的配色方案
    return {
        backgroundColor: backgroundColor,
        fontColor: fontColor,
        highlightColor: highlightColor,
        themeColor: themeColor
    };
}

export const generatePageByTemplate2 = (slide: pptxgen.Slide, item: ISlideItem, themeColor: string) => {

    // 生成主题色的不同颜色
    // const colors = generateColorScheme(themeColor);

    // 列宽和高度的参数
    const columnHeight = 2.5;
    const titleFontSize = 16;
    const descFontSize = 12;
    const columnTop = 1.5;

    let currentX = 0;

    slide.addText(item.title, {
        placeholder: 'Title',
        x: 0.7,
        y: 0.3,
        h: 0.5,
        w: 8,
        fontSize: 24,
        bold: true,
    })

    let slideWidth = 10;  // 幻灯片默认宽度为 10 英寸
    let gap = 0.3;        // 图片之间的空隙为 0.5 英寸
    let imageWidth = (slideWidth - 2 * gap) / 3;  // 计算每张图片的宽度


    if (item.list && item.list.length > 0) {
        item.list.forEach((listItem, index) => {
            if (index > 0) {
                currentX += (imageWidth + gap);
            }

            const currentY = columnTop;

            // 添加图片
            if (item.image && item.image[index]) {
                const img = item.image[index];
                slide.addImage({
                    path: img.src,
                    x: currentX,
                    y: currentY,
                    w: imageWidth,
                    h: columnHeight
                });
            }

            slide.addText(
                [
                    {
                        text: listItem.title + '\n', options: {
                            fontSize: 18,
                            bold: true,
                            // color: colors.fontColor,
                            lineSpacing: 26,
                            fill: null,
                            placeholder: 'Title'
                        }
                    },
                    {
                        text: listItem.description, options: {
                            fontSize: 14,
                            fill: null,
                            placeholder: 'Title'
                            // color: colors.fontColor,
                        }
                    }
                ],
                {
                    x: currentX + 0.1,
                    y: currentY + columnHeight,
                    w: imageWidth - 0.2,
                    h: 1.5,
                    align: 'left',
                    fill: null,
                    placeholder: 'Title',
                    lineSpacing: 80
                    // fill: {
                    //     color: index % 2 == 0 ? colors.highlightColor : lightenColor(colors.highlightColor, 0.4),
                    // }
                }
            )
        });
    }

    // 添加备注
    if (item.notes) {
        slide.addNotes(item.notes);
    }

};


export const generatePageByTemplate1 = (slide: pptxgen.Slide, item: ISlideItem, themeColor: string) => {

    // Generate color variants based on the theme color
    const colors = generateColorScheme(themeColor);
    // 设置背景颜色
    // slide.background = { color: colors.lighter };

    // 左侧图片区域
    if (item.image && item.image.length > 0) {
        // 从item.image数组选择高度高度和宽度比最大的图片
        const img = item.image.reduce((prev, curr) => prev.height * prev.width > curr.height * curr.width ? prev : curr);
        console.log(img)
        const rate = img.height / img.width;
        const y: any = rate > 0.8 ? 0 : (3 - ((3.8 * rate) / 2));
        const h: any = rate > 0.8 ? '100%' : (3.8 * rate);
        slide.addImage({
            x: 0,
            y,
            w: 3.8,
            h,
            path: img.src
        });
    }
    // 添加标题
    slide.addText(item.title, {
        placeholder: 'Title',
        x: 4.3,
        y: 0.3,
        h: 0.5,
        w: 5.5,
        fontSize: 24,
        bold: true,
    })
    // 右侧列表区域
    const listX = 4.3; // 图片结束后开始的 x 坐标
    const listY = 1; // 列表的 y 坐标
    const titleHeight = 0.3; // 标题高度
    const descHeight = 0.7; // 描述高度
    const gap = 0.2; // 间距
    if (item.list && item.list.length > 0) {
        let totalHeight = 0; // 总高度

        item.list.forEach((listItem, index) => {
            const titleY = listY + totalHeight; // 每个项目的 Y 坐标按顺序排列
            slide.addText(
                [
                    {
                        text: listItem.title + '\n',
                        options: {
                            fontSize: 18,
                            bold: true,
                            // color: colors.fontColor,
                            lineSpacing: 22,
                            fill: null,
                            placeholder: 'Title',
                        }
                    },
                    {
                        text: listItem.description,
                        options: {
                            fontSize: 14,
                            fill: null,
                            placeholder: 'Title',
                            // color: colors.fontColor,
                        }
                    }
                ],
                {
                    x: listX,
                    y: titleY,
                    w: 5.5,
                    h: titleHeight + descHeight,
                    align: 'left',
                    placeholder: 'Title',
                    margin: [0.2, 0.2, 0.2, 0.2]
                    // fill: {
                    //     color: index % 2 == 0 ? colors.highlightColor : lightenColor(colors.highlightColor, 0.4),
                    // }
                }
            )
            // 累加高度
            totalHeight += titleHeight + descHeight + gap;
        });
    }


    // 添加备注
    if (item.notes) {
        slide.addNotes(item.notes);
    }
};

export const generateSlides = async (elements: ISlideItem[], options: ISlideOptions = {
    outputType: 'base64',
    download: false
}): Promise<string | ArrayBuffer | Blob | Uint8Array> => {
    const { outputType = 'base64', download = false } = options;
    const pptx = new pptxgen();
    const themeColor = '#1abc9c'; // 设置主题色
    // 生成主题色的不同颜色
    const colors = generateColorScheme(themeColor);

    // console.log(colors)
    for (let i = 0; i < elements.length; i++) {
        const item = elements[i];
        const { type, title, subtitle, image, text, list, notes } = item;
        const slide = pptx.addSlide();
        // slide.background = { color: colors.backgroundColor };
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
        if (type == 'slide') {
            slide.addText(text, { placeholder: 'Content', x: 1, y: "40%", w: 8, h: 1, fontSize: 36, fill: null, align: "center" });
            continue;
        }
        if (type == 'section') {
            const num = Math.random();
            if (num < 0.5) {
                generatePageByTemplate1(slide, item, '#F5F5F5');
            } else {
                generatePageByTemplate2(slide, item, '#F5F5F5');
            }
        }


        // let textWidth: any = 8;
        // let isLeft;

        // try {
        //     if (image && image.src) {
        //         const rate = image.height / image.width;
        //         const y: any = rate > 0.8 ? 0 : (3 - ((3.8 * rate) / 2));
        //         const h: any = rate > 0.8 ? '100%' : (3.8 * rate);
        //         if (slideCount++ % 2 == 0) {
        //             isLeft = true;
        //             slide.addImage({
        //                 x: 0,
        //                 y,
        //                 w: 3.8,
        //                 h,
        //                 path: image.src
        //             });
        //         } else {
        //             isLeft = false;
        //             slide.addImage({
        //                 x: '62%',
        //                 y,
        //                 w: 3.8,
        //                 h,
        //                 path: image.src
        //             });
        //         }
        //     }
        //     if (image && image.src) {
        //         textWidth = '56%';
        //     }
        // } catch (e) {
        //     console.log(e)
        // }


        // const texts: any = [];

        // let x: any;
        // if (isLeft) {
        //     x = '40%';
        // } else {
        //     x = '7%';
        // }

        // slide.addText(title, { placeholder: 'Title', x, y: 1.1, w: textWidth, h: 1, fontSize: 30, fill: null, align: "left" });

        // if (text) {
        //     texts.push({
        //         text: text,
        //         options: {
        //             objectName: 'Content', placeholder: '1',
        //             // w: textWidth,
        //             h: 1,
        //             fontSize: 15, bullet: false, fit: 'resize'
        //         }
        //     })
        // }
        // if (list && list.length > 0) {
        //     texts.push({
        //         text: [''].concat(list)?.join('\n'),
        //         options: {
        //             objectName: 'Content',
        //             placeholder: '1',
        //             // w: textWidth,
        //             h: 1,
        //             fontSize: 15, bullet: true, fit: 'resize',
        //         }
        //     })
        // }

        // slide.addText(texts, {
        //     x, y: 2, w: textWidth, fontSize: 15, h: '60%', fit: 'resize', valign: 'top', align: 'left', lineSpacing: 25
        // });


        // if (notes) {
        //     slide.addNotes(notes);
        // }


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