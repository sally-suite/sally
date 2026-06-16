import { NextResponse } from "next/server";
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const MEMORIES_DIR = path.join(os.homedir(), '.Sally', 'memories');

export async function POST(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized: Missing email header" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { name, content } = body;

    if (!name) {
      return NextResponse.json({ code: 400, data: null, message: "Missing memory name" }, { status: 400 });
    }

    if (!content) {
      return NextResponse.json({ code: 400, data: null, message: "Missing memory content" }, { status: 400 });
    }

    // Prevent directory traversal
    if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
      return NextResponse.json({ code: 400, data: null, message: "Invalid memory name" }, { status: 400 });
    }

    // Ensure memories directory exists
    await fs.mkdir(MEMORIES_DIR, { recursive: true });

    const memoryFilePath = path.join(MEMORIES_DIR, `${name}.json`);
    const now = new Date().toISOString();

    let existingMemory: { name: string; content: string; createdAt: string } | null = null;
    try {
      const existingContent = await fs.readFile(memoryFilePath, 'utf-8');
      existingMemory = JSON.parse(existingContent);
    } catch {
      // File doesn't exist yet, will create
    }

    const memory = {
      name,
      content,
      createdAt: existingMemory?.createdAt || now,
      updatedAt: now,
    };

    await fs.writeFile(memoryFilePath, JSON.stringify(memory, null, 2), 'utf-8');

    return NextResponse.json({
      code: 0,
      data: memory,
      message: existingMemory ? "Memory updated successfully" : "Memory created successfully"
    });
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to save memory" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}