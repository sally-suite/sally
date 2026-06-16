import { NextResponse } from "next/server";
import Project from "@/models/projects";
import fs from 'fs/promises';
import { getProjectRoot, resolveProjectPath } from "../utils";

export async function POST(req: Request) {
    const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';
    if (!email) {
        return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { projectId, dirPath } = body;

        if (!projectId || !dirPath) {
            return NextResponse.json({ code: 400, data: null, message: "Missing projectId or dirPath" }, { status: 400 });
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

        await fs.mkdir(resolvedPath, { recursive: true });

        return NextResponse.json({ code: 0, data: null, message: "Directory created successfully" });
    } catch (error: any) {
        return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to create directory" }, { status: 500 });
    }
}