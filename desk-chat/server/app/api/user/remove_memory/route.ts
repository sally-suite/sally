import { NextResponse } from "next/server";
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const MEMORIES_DIR = path.join(os.homedir(), '.Sally', 'memories');

export async function POST(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { name } = body;

    if (!name) {
      return NextResponse.json({ code: 400, data: null, message: "Missing memory name" }, { status: 400 });
    }

    // Prevent directory traversal
    if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
      return NextResponse.json({ code: 400, data: null, message: "Invalid memory name" }, { status: 400 });
    }

    const memoryFilePath = path.join(MEMORIES_DIR, `${name}.json`);

    try {
      await fs.unlink(memoryFilePath);
    } catch (err: any) {
      if (err.code === 'ENOENT') {
        return NextResponse.json({ code: 404, data: 0, message: "Memory not found" });
      }
      throw err;
    }

    return NextResponse.json({ code: 0, data: 1, message: "delete success" });
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to delete memory" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}