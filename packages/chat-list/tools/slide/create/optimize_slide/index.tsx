
import description from './description.md';
import { ChatState, ITool } from 'chat-list/types/plugin';
import slideApi from '@api/slide';
import React from 'react';
import CardSlideRender from 'chat-list/components/card-slide-render';
import { generateSlide } from '../generate_ppt_by_step_v3/util';


export const func = async ({ slide_type = 'list', from_page, to_page, language, context }: { slide_type: string, from_page: string, to_page: string, language: string, context: ChatState }) => {

    const { setTyping, showMessage } = context;
    const slides = await slideApi.getSlides(false);
    let start = 0, end = slides.length - 1;

    if (from_page && Number(from_page) > 0) {
        start = Number(from_page) - 1;
        end = start;
    }
    if (to_page && Number(to_page) > 0) {
        end = Number(to_page) - 1;
    }

    const slideImages: any[] = [];
    let slideElements: any[] = [];
    let msg = null;
    for (let i = start; i <= end; i++) {
        const item = slides[i];
        setTyping(true);
        const result = await slideApi.getSlidesText(item.id);
        for (let j = 0; j < result.length; j++) {
            const { texts } = result[j];
            const description = texts.join('\n');
            const { slide, images } = await generateSlide({ title: '', description, type: slide_type as any }, '', language, slide_type === 'list');
            slideElements = slideElements.concat([slide]);

            if (images && images.length > 0) {
                slideImages.push({ title: slide.title, images });
            }

            if (!msg) {
                msg = showMessage(
                    <CardSlideRender
                        status={'done'}
                        slideData={slideElements}
                        slideImages={slideImages}
                        metadata={{
                            title: '',
                            subject: '',
                            author: 'Your Name',
                            company: 'Your Company',
                        }} />
                    , 'assistant', 'card');
            } else {
                msg.update(
                    <CardSlideRender
                        status={'done'}
                        slideData={slideElements}
                        slideImages={slideImages}
                        metadata={{
                            title: '',
                            subject: '',
                            author: 'Your Name',
                            company: 'Your Company',
                        }} />
                );
            }
        }
    }

    return "Task completed, please let user check the generated slides and insert the slide into the presentation, and the slide is AI-generated and is not guaranteed to be accurate, so please be sure to proofread";

};

export default {
    type: 'function',
    name: 'optimize_slide',
    description,
    parameters: {
        "type": "object",
        "properties": {
            "from_page": {
                "type": "string",
                "description": `Generate from page number,default is empty`
            },
            "to_page": {
                "type": "string",
                "description": `Generate to page,default is empty`
            },
            "slide_type": {
                "type": "string",
                "description": `Inculde types: list,chart,table,default is list`
            },
            "language": {
                "type": "string",
                "description": `Language of the PPT`
            }
        },
        "required": [
            "from_page",
            "to_page",
            'language'
        ]
    },
    func
} as unknown as ITool;

