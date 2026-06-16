import { NextResponse } from "next/server";
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const SKILLS_DIR = path.join(os.homedir(), '.Sally', 'skills');

export async function POST(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { name } = body;

    if (!name) {
      return NextResponse.json({ code: 400, data: null, message: "Missing skill name" }, { status: 400 });
    }

    // Prevent directory traversal
    if (name.includes('/') || name.includes('\\') || name === '..' || name === '.') {
      return NextResponse.json({ code: 400, data: null, message: "Invalid skill name" }, { status: 400 });
    }

    const skillDirPath = path.join(SKILLS_DIR, name);

    try {
      await fs.rm(skillDirPath, { recursive: true, force: false });
    } catch (err: any) {
      if (err.code === 'ENOENT') {
        return NextResponse.json({ code: 404, data: 0, message: "Skill not found" });
      }
      throw err;
    }

    return NextResponse.json({ code: 0, data: 1, message: "delete success" });
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to delete skill" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}
