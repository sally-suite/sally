import { NextResponse } from "next/server";

/**
 * This endpoint is called by the frontend to trigger an Electron native folder selection dialog.
 * Since Next.js runs in the Electron main process context, we need to handle this
 * via a custom mechanism. In the desktop environment, the frontend can use
 * <input type="file" webkitdirectory> to select folders, or we can use Electron's IPC.
 *
 * This endpoint informs the frontend about the folder selection capability.
 * The actual folder selection is handled on the frontend side using:
 * 1. Electron's IPC bridge (if exposed via preload script)
 * 2. Or HTML5 <input type="file" webkitdirectory> element
 * 3. Or manual path input
 */
export async function GET(req: Request) {
    return NextResponse.json({
        code: 0,
        data: {
            available: false, // No native dialog via HTTP API
            message: "Use frontend folder picker (input[webkitdirectory] or manual path input)"
        },
        message: ""
    });
}

export async function POST(req: Request) {
    const email: string = req.headers.get('user-email') || req.headers.get('email') || '';
    if (!email) {
        return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { action } = body;

        if (action === 'check_available') {
            return NextResponse.json({
                code: 0,
                data: {
                    available: false, // Will use frontend HTML input
                    method: 'webkitdirectory'
                },
                message: ""
            });
        }

        return NextResponse.json({ code: 400, data: null, message: "Unknown action" }, { status: 400 });
    } catch (error: any) {
        return NextResponse.json({ code: 500, data: null, message: error.message || "Internal error" }, { status: 500 });
    }
}