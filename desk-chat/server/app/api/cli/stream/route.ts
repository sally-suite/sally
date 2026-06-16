import { spawn } from "child_process";

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
    try {
        const { command, cwd, timeout = 30000 } = await req.json();

        if (!command || typeof command !== 'string') {
            return new Response(
                JSON.stringify({ code: -1, message: "Missing or invalid 'command' parameter" }),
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
            /:(){ :\|:& };:/,
        ];

        for (const pattern of dangerousPatterns) {
            if (pattern.test(command)) {
                return new Response(
                    JSON.stringify({ code: -1, message: "Command rejected for security reasons" }),
                    { status: 403 }
                );
            }
        }

        const options: any = { shell: true };
        if (cwd && typeof cwd === 'string') {
            options.cwd = cwd;
        }

        const abortController = new AbortController();
        const timer = setTimeout(() => {
            abortController.abort();
            child.kill('SIGTERM');
        }, timeout);

        // Auto-detect node command and use Electron's built-in Node.js
        let resolvedCommand = command;
        let resolvedArgs: string[] = [];

        if (/^node\b/.test(command.trim())) {
            const parts = command.trim().split(/\s+/);
            resolvedCommand = process.execPath;
            resolvedArgs = parts.slice(1);
        }

        const child = spawn(resolvedCommand, resolvedArgs, {
            ...options,
            signal: abortController.signal,
        });

        const encoder = new TextEncoder();

        const stream = new ReadableStream({
            async start(controller) {
                const push = (type: 'stdout' | 'stderr' | 'done' | 'error', data: any) => {
                    const line = JSON.stringify({ type, data }) + '\n';
                    controller.enqueue(encoder.encode(line));
                };

                child.stdout.on('data', (chunk: Buffer) => {
                    push('stdout', chunk.toString());
                });

                child.stderr.on('data', (chunk: Buffer) => {
                    push('stderr', chunk.toString());
                });

                child.on('close', (exitCode) => {
                    clearTimeout(timer);
                    push('done', { exitCode });
                    controller.close();
                });

                child.on('error', (err) => {
                    clearTimeout(timer);
                    push('error', err.message);
                    controller.close();
                });
            },
        });

        return new Response(stream, {
            headers: {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
            },
        });
    } catch (error: any) {
        console.error('CLI stream error:', error);

        const encoder = new TextEncoder();
        const errorLine = JSON.stringify({ type: 'error', data: error.message || 'Unknown error' }) + '\n';

        return new Response(
            new ReadableStream({
                start(controller) {
                    controller.enqueue(encoder.encode(errorLine));
                    controller.close();
                },
            }),
            {
                headers: {
                    'Content-Type': 'text/event-stream',
                    'Cache-Control': 'no-cache',
                },
            }
        );
    }
}