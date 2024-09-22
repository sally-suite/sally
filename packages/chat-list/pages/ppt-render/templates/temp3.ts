import { ISlideItem, Slide, SlideElement } from "chat-list/types/api/slide";


export default function generateSlide(slideItem: ISlideItem): Slide {
    const elements: SlideElement[] = [];
    let yPosition = 0.5;
    const height = 5.6;
    const gap = (height - 1.5) / slideItem.list.length;
    // Add title
    elements.push({
        type: 'text',
        content: slideItem.title,
        style: {
            fontSize: 30,
            fontColor: '#000080',
            fontFamily: 'Arial',
            bold: true,
        },
        position: { x: 4.3, y: yPosition },
        size: { width: 9, height: 0.8 },
    });
    yPosition += 0.5;

    // Add subtitle if exists
    // if (slideItem.subtitle) {
    //     elements.push({
    //         type: 'text',
    //         content: slideItem.subtitle,
    //         style: {
    //             fontSize: 20,
    //             fontColor: '#000080',
    //             fontFamily: 'Arial',
    //             bold: false
    //         },
    //         position: { x: 4.3, y: yPosition },
    //         size: { width: 9, height: 0.6 },
    //     });
    //     yPosition += 0.6;
    // } else {
    yPosition += 0.3;
    // }

    // Add list items if exist
    if (slideItem.list) {
        slideItem.list.forEach((item, index) => {
            elements.push({
                type: 'text',
                content: [
                    {
                        text: item.title,
                        style: {
                            bold: true,
                            fontSize: 18,
                            lineSpacing: 18,
                            spaceAfter: 8,
                            fontColor: '#000000',
                            fontFamily: 'Arial',
                        }
                    },
                    {
                        text: item.description,
                        style: {
                            bold: false,
                            fontSize: 14,
                            lineSpacing: 18,
                            fontColor: '#000000',
                            fontFamily: 'Arial',
                        }
                    }
                ],
                style: {
                    fontSize: 18,
                    fontColor: '#000000',
                    fontFamily: 'Arial',
                },
                position: { x: 4.3, y: yPosition },
                size: { width: 5.5, height: 0.5 },
            });
            yPosition += gap;
        });
    }

    // Add images if exist
    if (slideItem.image && slideItem.image.length > 0) {
        const img = slideItem.image[0];
        elements.push({
            type: 'image',
            src: img.src,
            alt: ``,
            position: {
                x: 0,
                y: 0
            },
            size: {
                width: 3.8,
                height: 5.6
            },
        });
    }

    return {
        id: '',
        layout: 'CUSTOM',
        background: {
            color: slideItem.background?.color || '#FFFFFF',
        },
        elements: elements,
    };
}