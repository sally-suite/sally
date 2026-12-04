import pdfjsLib from 'pdfjsLib';

// 统一设置 worker 路径，避免多处重复设置
if(pdfjsLib){
    if(window.SERVER_URL && window.SERVER_URL != "{SERVER_URL}"){
        pdfjsLib.GlobalWorkerOptions.workerSrc = `${window.SERVER_URL}/lib/pdfjs/pdf.worker.mjs`
    }else{
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/lib/pdfjs/pdf.worker.mjs'
    }
}

export default pdfjsLib;