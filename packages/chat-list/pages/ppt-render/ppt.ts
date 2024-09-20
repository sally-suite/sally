
import { Presentation } from 'chat-list/types/api/slide';
import pptxgen from 'pptxgenjs'

export function generatePPT(pptStructure: Presentation) {
    const pres = new pptxgen();

    // 设置元数据
    pres.title = pptStructure.metadata.title;
    pres.subject = pptStructure.metadata.subject;
    pres.author = pptStructure.metadata.author;
    pres.company = pptStructure.metadata.company;

    // 设置主题
    pres.theme = {
        headFontFace: pptStructure.theme.fonts.title,
        bodyFontFace: pptStructure.theme.fonts.body,
        // colors: {
        //     accent1: pptStructure.theme.colors.primary,
        //     accent2: pptStructure.theme.colors.secondary
        // }
    };

    // 遍历每个幻灯片
    pptStructure.slides.forEach(slideData => {
        const slide = pres.addSlide({ masterName: slideData.layout });

        // 设置背景
        if (slideData.background.color) {
            slide.background = { color: slideData.background.color };
        }
        if (slideData.background.image) {
            slide.background = { path: slideData.background.image };
        }

        // 添加元素
        slideData.elements.forEach((element) => {
            switch (element.type) {
                case 'title':
                case 'text':
                    slide.addText(element.content, {
                        x: element.position.x,
                        y: element.position.y,
                        w: element.size.width,
                        h: element.size.height,
                        fontSize: element.style.fontSize,
                        color: element.style.fontColor,
                        fontFace: element.style.fontFamily,
                        bold: element.style.bold,
                        italic: element.style.italic,
                        // underline: element.style.underline,
                        bullet: element.style.bullet
                    });
                    break;

                case 'image':
                    slide.addImage({
                        path: element.src,
                        x: element.position.x,
                        y: element.position.y,
                        w: element.size.width,
                        h: element.size.height
                    });
                    break;

                case 'chart':
                    slide.addChart(
                        pptxgen.charts[element.chartType],
                        element.data,
                        {
                            x: element.position.x,
                            y: element.position.y,
                            w: element.size.width,
                            h: element.size.height
                        }
                    );
                    break;
            }
        });
    });

    // 保存PPT
    pres.writeFile({ fileName: pptStructure.metadata.title + ".pptx" });
}