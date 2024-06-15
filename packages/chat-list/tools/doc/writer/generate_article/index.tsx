
import description from './description.md'
import { ChatState, ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc'
import { generateCatalog, generatePage } from './util';
// import pptData from './ppt.json'
import { buildChatMessage, getImgSize, proxyImage, searchImage } from 'chat-list/utils';
import CardSlideImages from 'chat-list/components/card-slide-images';
import React from 'react';
// import imageStore from 'chat-list/utils/image'
import { IChatMessage } from 'chat-list/types/message';
import { searchStore } from 'chat-list/utils/vertor'
import { IChapterItem } from 'chat-list/types/api/doc';
import catelogData from './catelog.json'
import pageData from './pagedata.json'
import serApi from "@api/index";
import { SearchResult } from 'chat-list/types/search';

// import creaetLayoutPrompt from './prompts/create-layout.md'
// import { chatByPrompt } from 'chat-list/service/message';
// import { template } from 'chat-list/utils';
export const func = async ({ reference, webpage_urls = [], is_add_image = true, message, word_count = 500, language, context }: {
    reference: string,
    webpage_urls: string[],
    message: IChatMessage,
    language: string,
    word_count: number,
    is_add_image: boolean,
    is_use_search: boolean,
    context: ChatState
}) => {
    // 生成大纲
    // 根据大纲生成每页内容和配图建议
    // 根据配图建议生成内容
    const { appendMsg, setTyping } = context;
    // const slideElements: ISlideItem[] = [];
    // 三页以内不生成首页和Overview 
    let fileId = '', fileContent = '';
    // let wordCount = word_count + '';
    if (message?.files && message?.files.length > 0) {
        fileId = message.files[0].name;
        fileContent = message.content;
    }

    if (webpage_urls && webpage_urls.length > 0) {
        fileId = webpage_urls.join(',');
        try {
            const ps = await Promise.all(webpage_urls.map(async (url) => {
                const results = await serApi.search({
                    keyword: url
                }) as SearchResult[];
                return results.map(r => (r.content || r.snippet)).join('\n')
            }))
            fileContent += ps.join('\n')
        } catch (e) {
            return "Searching for web content failed, please try another web link.";
        }
    }
    const catalog = await generateCatalog(reference, language)
    // const catalog = pptData;
    // console.log('catelog', catalog)
    const title = catalog.cover?.title;
    const subTitle = catalog.cover?.subtitle;
    const slides = catalog?.chapters || [];

    const slideElements: IChapterItem[] = [];
    slideElements.push({
        type: 'cover',
        title: title,
        subtitle: subTitle,
    });
    await docApi.insertTitle(title, 0)
    await docApi.insertTitle(subTitle, 0.5)
    slideElements.push({
        type: 'overview',
        title: title,
        text: catalog.overview.content
    });
    await docApi.insertParagraph('')
    await docApi.insertParagraph(catalog.overview.content)
    await docApi.insertParagraph('')

    const wordCount = Math.round(word_count / slides.length);
    for (let i = 0; i < slides.length; i++) {
        setTyping(true)
        const item = slides[i];
        try {
            let refer = 'NONE';
            if (fileId && fileContent) {
                const result = await searchStore(fileId, fileContent, item.description, 3)
                refer = result.join('\n');
            }

            const page = await generatePage(item.title, item.description, JSON.stringify(catalog, null, 2), refer, wordCount, language);
            // console.log(page)
            let images: string[] = []
            if (is_add_image) {
                images = await searchImage(page.image_search_keywords, 4)
                appendMsg(buildChatMessage(<CardSlideImages title={page.title} images={images} />, 'card', 'assistant'))
            }
            let size;
            let imageBase64;
            try {
                for (let i = 0; i < images.length; i++) {
                    const image = await proxyImage(images[i]);
                    if (!image) {
                        continue;
                    }
                    size = await getImgSize(image)
                    imageBase64 = image
                    break;
                }
            } catch (e) {
                console.log(e)
            }
            await docApi.insertParagraph('')
            await docApi.insertTitle(page.title, 1)
            await docApi.insertParagraph(page.paragraphs)
            if (imageBase64) {
                // console.log(imageBase64)
                await docApi.insertImage(imageBase64, size?.width, size?.height, "", "", "End")
            }
            await docApi.insertParagraph('')
            // slideElements.push({
            //     type: 'page',
            //     title: page.title,
            //     text: page.content,
            //     image: {
            //         src: imageBase64,
            //         width: size?.width,
            //         height: size?.height
            //     }
            // })

        } catch (e) {
            console.log(e)
            continue;
        }
    }

    await docApi.insertParagraph('')
    await docApi.insertTitle(catalog.summary.title, 1)
    await docApi.insertParagraph(catalog.summary.content)
    await docApi.insertParagraph('')
    await docApi.insertParagraph(catalog.summary.keywords.join(', '))

    return "Task completed,tell user edit the article and select the right images from image list.";
}

export default {
    type: 'function',
    name: 'generate_article',
    description,
    parameters: {
        "type": "object",
        "properties": {
            "reference": {
                "type": "string",
                "description": `References from context, not include web link.`
            },
            "webpage_urls": {
                "type": 'array',
                "description": `Webpage urls from context or reference,can be empty array.`,
                "items": {
                    "type": "string"
                }
            },
            "word_count": {
                "type": "number",
                "description": `Default is 1000, set to a number to limit the number of words in the generated content.`
            },
            "is_add_image": {
                "type": "boolean",
                "description": `Default is true, set to true if the user wants to add image.`
            },
            "language": {
                "type": "string",
                "description": `Language of the Article`
            }
        },
        "required": [
            "reference",
            "webpage_urls",
            "is_add_image",
            "language"
        ]
    },
    func
} as unknown as ITool;

