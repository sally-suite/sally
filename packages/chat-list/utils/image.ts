import Tesseract from 'Tesseract';

export default async function parseImage(file: File, language = 'eng', onLog?: (info: string) => void) {
    if (!file || !file.type.startsWith('image')) {
        return;
    }
    // const { data: { text } } = await Tesseract.recognize(
    //     file,
    //     language,
    //     {
    //         logger: (info: string) => onLog?.(info) // 可选的日志记录
    //     }
    // );
    // console.log(language)
    const worker = await Tesseract.createWorker(language);
    const { data: { text } } = await worker.recognize(file);
    await worker.terminate();
    return text;
}

export const parseImages = async (files: File[], language = 'eng', onLog?: (info: string) => void) => {
    for (let i = 0; i < files.length; i++) {
        const file = files[i] as any;
        const text = await parseImage(file, language, onLog)
        file['content'] = text;
    }
    return files;
}