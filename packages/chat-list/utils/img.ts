import { Canvg } from 'canvg'
import { blobToBase64Image } from './common';
import api from '@api/index';
import { ImageSearchResult } from 'chat-list/types/search';

export function resizeImg(base64Data: string, newWidth: number, newHeight: number) {
    const img = new Image();
    img.src = base64Data;
    return new Promise((resolve, reject) => {
        img.onload = function () {
            const canvas = document.createElement('canvas');
            canvas.width = newWidth;
            canvas.height = newHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, newWidth, newHeight);
            const resizedBase64Data = canvas.toDataURL('image/png');
            resolve(resizedBase64Data);
        };
    });
}

export const getImgSize = (base64Data: string): Promise<{ width: number, height: number }> => {
    return new Promise((resolve) => {
        const img = new Image();
        img.src = base64Data;
        img.onload = () => {
            const width = img.width;
            const height = img.height;
            resolve({ width, height });
        };
    });
}

export async function svgToImage(svgElement: SVGElement) {
    const rect = svgElement.getBoundingClientRect();
    const width = rect.width * 4;
    const height = rect.height * 4;
    const canvas = document.createElement('canvas');
    // canvas.style.width = `${rect.width * 4}px`;
    // canvas.style.height = `${rect.height * 4}px`;
    const ctx = canvas.getContext('2d')
    const svgXml = new XMLSerializer().serializeToString(svgElement);
    const v = await Canvg.from(ctx, svgXml)
    v.resize(width, height, 'xMidYMid meet')
    await v.render()

    const imageDataURL = canvas.toDataURL('image/png');
    return imageDataURL;
}
export function svgAsPng(svgElement: SVGElement, superScaling = 1) {
    return new Promise((resolve) => {
        const can = document.createElement('canvas'), // Not shown on page
            ctx = can.getContext('2d'),
            loader = new Image(); // Not shown on page

        // const vb = svgElement.getAttribute('viewBox').split(' ');

        // let width = parseInt(vb[2]),
        //     height = parseInt(vb[3]);
        // debugger;
        // if (!width || !height) {
        //     debugger;
        //     const bound = svgElement.getBoundingClientRect();
        //     width = bound.width;
        //     height = bound.height;
        // }

        const bound = svgElement.getBoundingClientRect();
        const width = bound.width;
        const height = bound.height;

        svgElement.setAttribute('width', width + '');
        svgElement.setAttribute('height', height + '');
        loader.width = can.width = width * superScaling;
        loader.height = can.height = height * superScaling;
        loader.onload = function () {
            ctx.drawImage(loader, 0, 0, loader.width, loader.height);
            // cb(can.toDataURL(), loader.width, loader.height);
            resolve({
                width: loader.width,
                height: loader.height,
                data: can.toDataURL()
            })
        };
        const svgAsXML = new XMLSerializer().serializeToString(svgElement);
        loader.src = 'data:image/svg+xml,' + encodeURIComponent(svgAsXML);
    })
}

export const isImageLink = (link: string) => {
    try {
        if (link.startsWith('http')) {
            const url = new URL(link);
            const ext = url.pathname.split('.').pop();
            if (ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'gif' || ext === 'svg') {
                return true;
            }
        }
    } catch (e) {
        return false;
    }
}


export const searchImage = async (keyword: string, num = 1): Promise<string[]> => {
    try {
        const results = await api.searchImages({
            keyword,
            num
        }) as ImageSearchResult[];

        const targets = results.filter(p => p.imageUrl);
        if (targets.length === 0) {
            return [];
        }
        // const url = targets[0].imageUrl;

        // const data = await proxyImage(url)
        // return data;
        return targets.map(p => p.imageUrl);
    } catch (e) {
        return [];
    }
}

export const proxyImage = async (url: string): Promise<string> => {
    try {
        const response = await api.imageProxy({
            url
        });
        // console.log(response)
        // const response = await fetch('');
        if (response) {
            const blob: Blob = await response.blob();
            const base64Image = await blobToBase64Image(blob)
            return base64Image;
        }
        return '';
    } catch (e) {
        return '';
    }
}
