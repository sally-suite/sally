import { ISlideItem, Slide } from "chat-list/types/api/slide";


const gapConfig: any = {
    2: 0.4,
    3: 0.3,
    4: 0.2,
}

export default function render(data: ISlideItem): Slide {

    const elements: any = [];
    // width :10
    const width = 10;
    const gap = gapConfig[data.list.length] || 0.3;
    const w = width - 1 - gap * (data.list.length - 1);
    const itemWidth = w / data.list.length;
    elements.push({
        type: 'text',
        content: data.title,
        style: {
            fontSize: 30,
            fontColor: '#004D40',
            fontFamily: 'Arial',
            bold: true,
            italic: false,
            underline: false,
        },
        position: {
            x: 0.5,
            y: 0.5,
        },
        size: {
            width: 9,
            height: 0.8,
        },
    })

    data.image.forEach((item, i) => {
        const x = 0.5 + i * (itemWidth + gap);
        elements.push({
            type: 'image',
            src: item.src,
            position: {
                x,
                y: 1.6,
            },
            size: {
                width: itemWidth,
                height: 2.1,
            },
        })
    })
    data.list.forEach((item, i) => {
        const x = 0.5 + i * (itemWidth + gap);
        elements.push({
            type: 'text',
            content: item.title,
            style: {
                fontSize: 18,
                fontColor: '#00695C',
                fontFamily: 'Arial',
                bold: true,
            },
            position: {
                x,
                y: 3.8,
            },
            size: {
                width: itemWidth,
                height: 0.5,
            },
        })
        elements.push({
            type: 'text',
            content: item.description,
            style: {
                fontSize: 14,
                fontColor: '#004D40',
                fontFamily: 'Arial',
            },
            position: {
                x,
                y: 4.2,
            },
            size: {
                width: itemWidth,
                height: 1,
            },
        })
    })

    return {
        id: 'slide1',
        layout: 'CUSTOM',
        background: {
            color: '#E0F2F1',
        },
        elements
    };
}