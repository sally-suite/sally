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

export const getImgSize = (base64Data: string): Promise<{ width: number | string, height: number | string }> => {
    return new Promise((resolve) => {
        if (!base64Data.startsWith('data:image')) {
            resolve({ width: 'auto', height: 'auto' })
        }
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

export const searchBase64Image = async (keyword: string, num = 1): Promise<{
    src: string;
    width: number;
    height: number;
}[]> => {
    const urls = await searchImage(keyword, num);
    const images = urls.slice(0, num);
    const base64Images = await Promise.all(images.map(proxyImage));
    const imageList = await Promise.all(base64Images.filter(p => p).map(async (image) => {
        const size = await getImgSize(image)
        return { src: image, width: size?.width, height: size?.height }
    }));
    return imageList;
}

export const getImageSizeByBatch = async (images: string[]): Promise<{
    src: string;
    width: number;
    height: number;
}[]> => {
    const base64Images = await Promise.all(images.map(proxyImage));
    const imageList = await Promise.all(base64Images.filter(p => p).map(async (image) => {
        const size = await getImgSize(image)
        return { src: image, width: size?.width, height: size?.height }
    }));
    return imageList;
}

/**
 * 裁剪图片函数
 * @param {string} base64Image - Base64格式的图片字符串
 * @param {number} cropWidth - 裁剪区域的宽度
 * @param {number} cropHeight - 裁剪区域的高度
 * @param {number} x - 裁剪区域左上角的X坐标
 * @param {number} y - 裁剪区域左上角的Y坐标
 * @returns {Promise<string>} - 返回裁剪后的图片的Base64字符串
 */
export function cropImage(base64Image: string, cropWidth: number, cropHeight: number, x: number, y: number): Promise<string> {
    if (!base64Image.startsWith('data:image/png;base64,')) {
        return Promise.resolve(base64Image);
    }
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.src = base64Image;

        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            // 设置canvas的宽高为裁剪后的大小
            canvas.width = cropWidth;
            canvas.height = cropHeight;

            // 绘制裁剪后的图像到canvas
            ctx.drawImage(
                img,
                x, y, cropWidth, cropHeight,  // 原图裁剪区域
                0, 0, cropWidth, cropHeight   // 目标画布上的位置及大小
            );

            // 获取裁剪后的Base64图像
            const croppedImage = canvas.toDataURL('image/png');
            resolve(croppedImage);
        };

        img.onerror = (error) => reject(error);
    });
}

/**
 * 按比例裁切图片
 * @param base64Image 图片base64
 * @param ratio 宽高比
 * @returns 
 */
export const corpImageByRatio = async (base64Image: string, ratio: number, imgWidth?: number) => {
    const img = await getImgSize(base64Image);
    const width = img?.width as number;
    const height = img?.height as number;

    let newWidth = height * ratio;

    let x = 0;
    let y = 0;

    if (width > newWidth) {
        y = 0;
        x = (width - newWidth) / 2; // 裁切宽度，使图片居中
    } else {
        newWidth = width;
        y = (height - newWidth / ratio) / 2; // 裁切高度，使图片居中
    }
    const tarImg = await cropImage(base64Image, newWidth, newWidth / ratio, x, y);
    if (imgWidth && imgWidth < newWidth) {
        const tarHeight = imgWidth / ratio;
        const img = await resizeImg(tarImg, imgWidth, tarHeight);
        return img;
    }
    return tarImg;
}