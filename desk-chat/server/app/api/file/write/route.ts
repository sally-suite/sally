import { NextResponse } from "next/server";
import Project from "@/models/projects";
import fs from 'fs/promises';
import path from 'path';
import { getProjectRoot, resolveProjectPath } from "../utils";

export async function POST(req: Request) {
    const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';
    if (!email) {
        return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { projectId, filePath, content, encoding = 'utf-8' } = body;

        if (!projectId || !filePath) {
            return NextResponse.json({ code: 400, data: null, message: "Missing projectId or filePath" }, { status: 400 });
        }
        if (content === undefined || content === null) {
            return NextResponse.json({ code: 400, data: null, message: "Missing content" }, { status: 400 });
        }

        const project = await Project.findOne({ where: { id: projectId, email } });
        if (!project) {
            return NextResponse.json({ code: 404, data: null, message: "Project not found" }, { status: 404 });
        }
        if (!project.path) {
            return NextResponse.json({ code: 400, data: null, message: "Project has no local storage path configured" }, { status: 400 });
        }

        const root = getProjectRoot(project);
        const resolvedPath = resolveProjectPath(root, filePath);

        // Ensure parent directory exists
        await fs.mkdir(path.dirname(resolvedPath), { recursive: true });

        if (encoding === 'base64') {
            const buffer = Buffer.from(content, 'base64');
            await fs.writeFile(resolvedPath, new Uint8Array(buffer));
        } else {
            await fs.writeFile(resolvedPath, content, 'utf-8');
        }

        return NextResponse.json({ code: 0, data: null, message: "File written successfully" });
    } catch (error: any) {
        return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to write file" }, { status: 500 });
    }
}