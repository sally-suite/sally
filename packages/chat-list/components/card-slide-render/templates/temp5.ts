import { ISlideItem, Slide, SlideElement, TextBlock, Theme } from "chat-list/types/api/slide";
import { titleFontSize, contentY } from './constants'
import { corpImageByRatio } from "chat-list/utils";


export async function render(slideItem: ISlideItem, theme: Theme): Promise<Slide> {
    const elements: SlideElement[] = [];
    let yPosition = 0.5;
    const width = 13.3;
    // const height = 7;
    // const gap = (height - contentY) / slideItem.list.length;
    // Add title
    elements.push({
        type: 'title',
        content: slideItem.title,
        style: {
            fontSize: titleFontSize,
            fontColor: theme.colors.title,
            fontFamily: theme.fonts.title,
            bold: true,
        },
        position: { x: 0.5, y: yPosition },
        size: { width: 7.5, height: 0.8 },
    });
    yPosition += (contentY - 0.5);

    // Add list items if exist
    if (slideItem.list) {
        const list: TextBlock[] = [];
        list.push(
            {
                text: slideItem.text,
                type: 'paragraph',
                style: {
                    bold: false,
                    fontSize: 16,
                    spaceBefore: 6,
                    spaceAfter: 4,
                    fontColor: theme.colors.text,
                    fontFamily: theme.fonts.body,
                    bullet: false
                }
            }
        )
        slideItem.list.forEach((item, index) => {
            list.push(
                {
                    type: 'heading',
                    text: item.title,
                    style: {
                        bold: false,
                        fontSize: 16,
                        spaceBefore: 6,
                        spaceAfter: 4,
                        fontColor: theme.colors.text,
                        fontFamily: theme.fonts.body,
                        bullet: true
                    }
                },
                // {
                //     text: item.description,
                //     style: {
                //         bold: false,
                //         fontSize: 16,
                //         lineSpacing: 16,
                //         spaceBefore: 8,
                //         spaceAfter: 8,
                //         fontColor: theme.colors.text,
                //         fontFamily: theme.fonts.body,
                //     }
                // }
            )
        });

        elements.push({
            type: 'text',
            content: list,
            style: {
                fontSize: 18,
                fontColor: theme.colors.text,
                fontFamily: theme.fonts.body,
                valign: 'top'
            },
            position: { x: 0.5, y: yPosition },
            size: { width: 7.5, height: 5.5 },
        });
    }

    // Add images if exist
    if (slideItem.image && slideItem.image.length > 0) {
        const image = slideItem.image[0];
        const radio = 5 / 7.5;
        const img = await corpImageByRatio(image.src, radio, 5 * 96)
        elements.push({
            type: 'image',
            src: img,
            alt: ``,
            position: {
                x: width - 5,
                y: 0
            },
            size: {
                width: 5,
                height: 7.5
            },
        });
    }

    return {
        id: '',
        layout: 'CUSTOM',
        background: {
            color: theme.colors.background
        },
        elements: elements,
        notes: slideItem.notes
    };
}

export default {
    render,
    name: 'Right image with description and list',
    image: false,
}