import { NextResponse } from "next/server";
import Project from "@/models/projects";

export async function POST(req: Request) {
    const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';
    if (!email) {
        return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { id, ...updateFields } = body;

        if (!id) {
            return NextResponse.json({ code: 400, data: null, message: "Missing project ID" }, { status: 400 });
        }

        // Only allow updating certain fields
        const allowedFields: (keyof typeof updateFields)[] = ['name', 'description', 'storage', 'path'];
        const sanitizedUpdates: any = {};
        for (const field of allowedFields) {
            if (field in updateFields) {
                sanitizedUpdates[field] = updateFields[field];
            }
        }

        if (Object.keys(sanitizedUpdates).length === 0) {
            return NextResponse.json({ code: 400, data: null, message: "No valid fields to update" }, { status: 400 });
        }

        const [updatedRows] = await Project.update(sanitizedUpdates, {
            where: { id, email }
        });

        if (updatedRows === 0) {
            return NextResponse.json({ code: 404, data: null, message: "Project not found or not owned by user" }, { status: 404 });
        }

        const updatedProject = await Project.findOne({ where: { id, email } });

        return NextResponse.json({ code: 0, data: updatedProject, message: "Project updated successfully" });
    } catch (error: any) {
        return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to update project" }, { status: 500 });
    }
}