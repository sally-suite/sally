import { chatByPrompt, chatByTemplate } from 'chat-list/service/message';
import cataLogPrompt from './prompts/create-catalog.md';
import outlinePrompt from './prompts/create-outline.md';
import createTablePrompt from './prompts/create-table.md';
import createListPrompt from './prompts/create-list.md';
import createChartPrompt from './prompts/create-chart.md';

import { blobToBase64, extractJsonDataFromMd, getImageSizeByBatch, searchImage, template } from 'chat-list/utils';
import api from "@api/index";
import { ImageSearchResult, SearchResult } from 'chat-list/types/search';
import themeList from 'chat-list/data/slides/theme.json';
import { Outline } from 'chat-list/types/api/slide';

export const SlidePrompts = {
    list: createListPrompt,
    table: createTablePrompt,
    chart: createChartPrompt,
};

export interface Presentation {
    title: string;
    subtitle: string;
    overview: string;
    table_of_contents: string[];
    slides: Slide[];
    theme: string;
}

export interface Slide {
    title: string;
    type: 'list' | 'table';
    description: string;
    list?: ContentItem[];
}

interface ContentItem {
    title: string;
    description: string;
}


export const generateCatalog = async (outline: string, reference: string, pageNum: string, language: string): Promise<Presentation> => {
    const result = await await chatByTemplate(cataLogPrompt, {
        outline,
        reference,
        page_num: pageNum + '',
        language,
        themes: themeList.map(item => item.name).join(','),
    }, {
        temperature: 0.7,
        max_tokens: 4000,
        // response_format: { "type": "json_object" },
    });
    return extractJsonDataFromMd(result.content);
};

export const generateOutline = async (input: string, pageNum: string, language: string, callback?: (done: boolean, result: any, stop: () => void) => void): Promise<string> => {
    const result = await chatByTemplate(outlinePrompt, {
        user_powerpoint_requirements: input,
        page_num: pageNum + '',
        language,
    }, {
        stream: true,
        temperature: 0.8,
        max_tokens: 3000,
    }, callback);
    return result.content;
};

export interface ISlidePage {
    title: string;
    content: string;
    list: {
        title: string;
        description: string;
    }[];
    type: 'list' | 'table' | 'chart' | 'cover' | 'catalog';
    table?: string[][];
    speaker_notes: string;
    image_search_keywords: string;
    data?: { chart_type?: string, name: string, labels: string[], values: number[] }[]
}

export const generatePage = async (title: string, description: string, catalog: string[], reference: string, language: string, type: 'list' | 'table' | 'chart' | 'cover' | 'catalog'): Promise<ISlidePage> => {
    const prompt = SlidePrompts[type] || createListPrompt;
    const result = await chatByTemplate(prompt, {
        title,
        type,
        description,
        catalog: JSON.stringify(catalog, null, 2),
        reference: reference || 'no reference',
        language
    }, {
        temperature: 0.8,
        max_tokens: 3000,
        response_format: { "type": "json_object" },
    });
    return extractJsonDataFromMd(result?.content);
};

export const generateSlide = async (item: Outline, reference: string, language: string, isAddImage: boolean): Promise<any> => {
    const page = await generatePage(item.title, item.description, [], reference, language, item.type);
    // console.log(page);
    let slideImages: any[] = [];
    let images: string[] = [];
    if (isAddImage && page.type == 'list') {
        images = await searchImage(page.image_search_keywords + ' png jpeg', 4);
        slideImages = slideImages.concat([{ title: page.title, images }]);
    }
    // setTyping(true)
    let imageList: any[] = [];
    if (images.length > 0) {
        imageList = await getImageSizeByBatch(images.slice(0, 5));
        if (imageList.length < 4) {
            const others = await getImageSizeByBatch(images.slice(5, 10));
            imageList = imageList.concat(others);
        }
    }

    return {
        slide: {
            type: item.type,
            title: page.title,
            text: page.content,
            list: page.list,
            table: page.table,
            notes: page.speaker_notes,
            data: page.data,
            image: imageList.map((item) => {
                return {
                    src: item.src,
                    width: item.width,
                    height: item.height
                };
            }),
            outline: item
        },
        images: slideImages
    }
}

export const searchContent = async (keyword: string) => {
    const results = await api.search({
        keyword
    }) as SearchResult[];
    const targets = results.filter(p => p.content);
    if (targets.length == 0) {
        return '';
    }
    const reply = targets.map((item) => {
        return `## ${item.title}\n\n${item.content}`;
    }).join('\n\n');

    return reply;
};