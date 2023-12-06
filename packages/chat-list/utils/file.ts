import mammoth from 'mammoth'
import pdfjsLib from 'pdfjsLib';
// import parseImage from './image';

export function parsePDF(file: File): Promise<string> {
    // pdfjsLib.GlobalWorkerOptions.workerSrc = 'path/to/pdf.worker.js';
    pdfjsLib.GlobalWorkerOptions.workerSrc = '//cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.269/pdf.worker.mjs';

    return new Promise((resolve, reject) => {
        const fileReader = new FileReader();

        fileReader.onload = function () {
            const typedArray = new Uint8Array(this.result);
            // Using PDF.js to parse PDF content
            const doc = pdfjsLib.getDocument(typedArray);
            doc.promise.then(function (pdfDoc: any) {
                let text = '';

                function extractText(pageNum: number) {
                    return pdfDoc.getPage(pageNum).then(function (page: any) {
                        return page.getTextContent().then(function (textContent: any) {
                            return textContent.items.map(function (item: any) {
                                return item.str;
                            }).join(' ');
                        });
                    });
                }

                // Iterate through each page and extract text
                const numPages = pdfDoc.numPages;
                const promises = Array.from({ length: numPages }, (_, i) => extractText(i + 1));
                Promise.all(promises).then(function (pageTexts) {
                    text = pageTexts.join('\n');
                    resolve(text);
                });
            }).catch(reject);
        };

        fileReader.readAsArrayBuffer(file);
    });
}

// Function to parse Word document and return a Promise
export function parseWord(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const fileReader = new FileReader();

        fileReader.onload = async function (e) {
            const result = await mammoth.extractRawText({ arrayBuffer: e.target.result });
            resolve(result.value);
        };

        fileReader.readAsArrayBuffer(file);
    });
}

// Function to parse Word document and return a Promise
export function parseText(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const fileReader = new FileReader();

        fileReader.onload = async function (e) {
            const textContent = e.target.result as string;
            resolve(textContent);
        };

        fileReader.readAsText(file);
    });
}

// Function to handle file input and dispatch parsing based on file type
export function parseDocument(file: File): Promise<string> {
    if (!file) {
        return;
    }
    if (file.type === 'application/pdf') {
        return parsePDF(file);
    } else if (file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        return parseWord(file)
    } else if (file.type === 'text/plain') {
        return parseText(file);
        // console.error('Unsupported file type');
    }
    else if (file.type.startsWith('image')) {
        // return parseImage(file);
        return Promise.resolve('');
    }
    else {
        return Promise.resolve('');
    }

}

export const parseDocuments = async (files: File[], onSuccess?: (file: File, index: number) => void) => {
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const text = await parseDocument(file);
        if (text) {
            (file as any)['content'] = text
        }
        await onSuccess?.(file, i)

    }
    const content = files.filter((p: any) => p['content']).map((file: any) => {
        return `
[FILE NAME]
${file.name}

[FILE CONTENT]
${file['content']}
                `
    }).join('\n');
    return content;
}

export function formatFileSize(fileSizeInBytes: number) {
    if (fileSizeInBytes < 1024) {
        return fileSizeInBytes + ' B';
    } else if (fileSizeInBytes < 1024 * 1024) {
        return (fileSizeInBytes / 1024).toFixed(2) + ' KB';
    } else if (fileSizeInBytes < 1024 * 1024 * 1024) {
        return (fileSizeInBytes / (1024 * 1024)).toFixed(2) + ' MB';
    } else {
        return (fileSizeInBytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    }
}