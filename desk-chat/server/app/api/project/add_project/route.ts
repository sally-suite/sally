import { NextResponse } from "next/server";
import Project from "@/models/projects";

export async function POST(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized: Missing email header" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { name, description, storage = 'local', path } = body;

    if (!name) {
      return NextResponse.json({ code: 400, data: null, message: "Missing project name" }, { status: 400 });
    }

    const project = await Project.create({
      name,
      description,
      email,
      storage,
      path,
    });

    return NextResponse.json({ code: 0, data: project, message: "Project created successfully" });
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to create project" }, { status: 500 });
  }
}
