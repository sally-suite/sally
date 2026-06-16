import { NextResponse } from "next/server";
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const MEMORIES_DIR = path.join(os.homedir(), '.Sally', 'memories');

interface MemoryInfo {
    name: string;
    content: string;
    createdAt?: string;
    updatedAt?: string;
}

async function readMemoryFromDir(memoryFilePath: string): Promise<MemoryInfo | null> {
    try {
        const stat = await fs.stat(memoryFilePath);
        const content = await fs.readFile(memoryFilePath, 'utf-8');
        const data = JSON.parse(content);

        if (!data.name || !data.content) {
            return null;
        }

        return {
            name: data.name,
            content: data.content,
            createdAt: data.createdAt || stat.birthtime.toISOString(),
            updatedAt: data.updatedAt || stat.mtime.toISOString(),
        };
    } catch {
        return null;
    }
}

export async function POST(req: Request) {
    const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

    if (!email) {
        return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
    }

    try {
        let body: any = {};
        try {
            body = await req.json();
        } catch (e) {
            return NextResponse.json({ code: 400, data: null, message: "Invalid request body" }, { status: 400 });
        }

        const { name } = body;

        // If a specific name is provided, return that single memory
        if (name) {
            // Prevent directory traversal
            if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
                return NextResponse.json({ code: 400, data: null, message: "Invalid memory name" }, { status: 400 });
            }

            const memoryFilePath = path.join(MEMORIES_DIR, `${name}.json`);
            const memory = await readMemoryFromDir(memoryFilePath);

            if (!memory) {
                return NextResponse.json({ code: 0, data: { name, content: "" }, message: "Memory not found" });
            }

            return NextResponse.json({ code: 0, data: memory, message: "" });
        }

        // Otherwise return all memories
        let memoryFiles: string[];
        try {
            memoryFiles = await fs.readdir(MEMORIES_DIR);
        } catch {
            return NextResponse.json({ code: 0, data: [], message: "" });
        }

        const memories: MemoryInfo[] = [];
        for (const fileName of memoryFiles) {
            if (!fileName.endsWith('.json')) continue;

            const memoryFilePath = path.join(MEMORIES_DIR, fileName);
            const memory = await readMemoryFromDir(memoryFilePath);
            if (!memory) continue;

            memories.push(memory);
        }

        // Sort by createdAt descending
        memories.sort((a, b) => {
            const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return dateB - dateA;
        });

        return NextResponse.json({ code: 0, data: memories, message: "" });
    } catch (error: any) {
        return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to fetch memories" }, { status: 500 });
    }
}

export async function GET(request: Request) {
    return NextResponse.json({ code: 0, data: "", message: "" });
}