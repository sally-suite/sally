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

        try {
            await fs.access(resolvedPath);
            return NextResponse.json({ code: 0, data: { exists: true }, message: "" });
        } catch {
            return NextResponse.json({ code: 0, data: { exists: false }, message: "" });
        }
    } catch (error: any) {
        return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to check path" }, { status: 500 });
    }
}