import { NextResponse } from "next/server";
import Project from "@/models/projects";
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { getProjectRoot, resolveProjectPath } from "../utils";

interface FileEntry {
    name: string;
    path: string;
    isDirectory: boolean;
    size?: number;
    lastModified?: number;
}

async function readDirRecursive(dir: string, root: string): Promise<FileEntry[]> {
    const entries: FileEntry[] = [];
    const items = await fs.readdir(dir, { withFileTypes: true });

    for (const item of items) {
        const fullPath = path.join(dir, item.name);
        const relativePath = '/' + path.relative(root, fullPath);
        const entry: FileEntry = {
            name: item.name,
            path: relativePath,
            isDirectory: item.isDirectory(),
        };

        if (!item.isDirectory()) {
            try {
                const stat = await fs.stat(fullPath);
                entry.size = stat.size;
                entry.lastModified = stat.mtimeMs;
            } catch {
        // stat failure, skip size info
    }
        }

        entries.push(entry);

        if (item.isDirectory()) {
            const subEntries = await readDirRecursive(fullPath, root);
            entries.push(...subEntries);
        }
    }

    return entries;
}

export async function POST(req: Request) {
    const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';
    if (!email) {
        return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { projectId, dirPath = '/', recursive = false } = body;

        if (!projectId) {
            return NextResponse.json({ code: 400, data: null, message: "Missing projectId" }, { status: 400 });
        }

        const project = await Project.findOne({ where: { id: projectId, email } });
        if (!project) {
            return NextResponse.json({ code: 404, data: null, message: "Project not found" }, { status: 404 });
        }
        if (!project.path) {
            return NextResponse.json({ code: 400, data: null, message: "Project has no local storage path configured" }, { status: 400 });
        }

        const root = getProjectRoot(project);
        const resolvedPath = resolveProjectPath(root, dirPath);

        // Verify the directory exists
        const stat = await fs.stat(resolvedPath);
        if (!stat.isDirectory()) {
            return NextResponse.json({ code: 400, data: null, message: "Path is not a directory" }, { status: 400 });
        }

        let entries: FileEntry[];
        if (recursive) {
            entries = await readDirRecursive(resolvedPath, root);
        } else {
            const items = await fs.readdir(resolvedPath, { withFileTypes: true });
            entries = items.map((item) => {
                const fullPath = path.join(resolvedPath, item.name);
                const relativePath = '/' + path.relative(root, fullPath);
                const entry: FileEntry = {
                    name: item.name,
                    path: relativePath,
                    isDirectory: item.isDirectory(),
                };
                if (!item.isDirectory()) {
                    try {
                        const s = fsSync.statSync(fullPath);
                        entry.size = s.size;
                        entry.lastModified = s.mtimeMs;
                    } catch {
                        // stat failure, skip size info
                    }
                }
                return entry;
            });
        }

        return NextResponse.json({ code: 0, data: { entries }, message: "" });
    } catch (error: any) {
        if (error.code === 'ENOENT') {
            return NextResponse.json({ code: 404, data: null, message: "Directory not found" }, { status: 404 });
        }
        return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to list directory" }, { status: 500 });
    }
}