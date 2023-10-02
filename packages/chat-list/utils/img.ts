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