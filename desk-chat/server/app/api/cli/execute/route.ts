import { NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export const maxDuration = 60;

export async function POST(req: Request) {
    try {
        const { command, cwd, timeout = 30000 } = await req.json();

        if (!command || typeof command !== 'string') {
            return NextResponse.json(
                { code: -1, data: null, message: "Missing or invalid 'command' parameter" },
                { status: 400 }
            );
        }

        // Security: disallow dangerous commands
        const dangerousPatterns = [
            /rm\s+-rf/,
            /sudo/,
            />\s*\/dev\//,
            /mkfs/,
            /dd\s+if=/,
            /:(){ :\|:& };:/, // fork bomb
        ];

        for (const pattern of dangerousPatterns) {
            if (pattern.test(command)) {
                return NextResponse.json(
                    { code: -1, data: null, message: "Command rejected for security reasons" },
                    { status: 403 }
                );
            }
        }

        const options: { cwd?: string; timeout: number } = { timeout };
        if (cwd && typeof cwd === 'string') {
            options.cwd = cwd;
        }

        const { stdout, stderr } = await execAsync(command, options);

        return NextResponse.json({
            code: 0,
            data: {
                stdout: stdout.trim(),
                stderr: stderr.trim(),
                exitCode: 0,
            },
            message: "success",
        });
    } catch (error: any) {
        console.error('CLI execution error:', error);

        return NextResponse.json({
            code: -1,
            data: {
                stdout: (error as any).stdout?.trim() || '',
                stderr: (error as any).stderr?.trim() || error.message || 'Unknown error',
                exitCode: (error as any).code || 1,
            },
            message: error.message || "Failed to execute command",
        });
    }
}