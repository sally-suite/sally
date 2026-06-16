import { NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";

export const maxDuration = 60;

export async function POST(req: Request) {
    try {
        const formData = await req.formData();
        const document = formData.get('document');

        if (!document || !(document instanceof File)) {
            return NextResponse.json({ code: -1, data: null, message: "No PDF file provided" }, { status: 400 });
        }

        // Read file as ArrayBuffer
        const arrayBuffer = await document.arrayBuffer();
        const data = new Uint8Array(arrayBuffer);

        // Dynamically import pdf-parse to avoid RSC/Webpack bundling issues with pdfjs-dist

        const parser = new PDFParse({ data });
        const result = await parser.getText();
        await parser.destroy();

        return NextResponse.json({ code: 0, data: null, text: result.text });
    } catch (error: any) {
        console.error('PDF parsing error:', error);
        return NextResponse.json({
            code: -1,
            data: null,
            message: error.message || "Failed to parse PDF"
        }, { status: 500 });
    }
}
