// electron/pdf-parser.js
// PDF parsing module for Electron main process.
// Uses pdf-parse (CJS build) to extract text from PDF buffers.
// This runs in pure Node.js environment (no Webpack/RSC), so pdfjs-dist works correctly.

const { ipcMain } = require('electron');

/**
 * Register IPC handler for PDF text extraction.
 * Called from renderer via: electronAPI.parsePdf(buffer)
 */
function registerPdfParser() {
  ipcMain.handle('pdf:parse', async (_event, buffer) => {
    const { PDFParse } = require('pdf-parse');
    const data = new Uint8Array(buffer);
    const parser = new PDFParse({ data });
    const result = await parser.getText();
    await parser.destroy();
    return result.text;
  });
}

module.exports = { registerPdfParser };