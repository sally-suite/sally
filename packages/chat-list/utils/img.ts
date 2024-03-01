import { Canvg, presets } from 'canvg'
import { blobToBase64Image } from './common';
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

export const isImageLink = (link: string) => {
    if (link.startsWith('http')) {
        const url = new URL(link);
        const ext = url.pathname.split('.').pop();
        if (ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'gif' || ext === 'svg') {
            return true;
        }
    }
}