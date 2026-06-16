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
        const { projectId, filePath } = body;

        if (!projectId || !filePath) {
            return NextResponse.json({ code: 400, data: null, message: "Missing projectId or filePath" }, { status: 400 });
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

        const stat = await fs.stat(resolvedPath);
        const relativePath = '/' + path.relative(root, resolvedPath);

        return NextResponse.json({
            code: 0,
            data: {
                name: path.basename(resolvedPath),
                path: relativePath,
                size: stat.size,
                lastModified: stat.mtimeMs,
                isDirectory: stat.isDirectory(),
                mimeType: stat.isDirectory() ? undefined : 'application/octet-stream',
            },
            message: ""
        });
    } catch (error: any) {
        if (error.code === 'ENOENT') {
            return NextResponse.json({ code: 404, data: null, message: "File not found" }, { status: 404 });
        }
        return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to stat file" }, { status: 500 });
    }
}