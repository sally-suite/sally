import pdfjsLib from 'pdfjsLib';

// 统一设置 worker 路径，避免多处重复设置
if(pdfjsLib){
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/lib/pdfjs/pdf.worker.mjs';
}

export default pdfjsLib;