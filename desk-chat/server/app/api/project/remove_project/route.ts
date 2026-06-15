import { NextResponse } from "next/server";
import Project from "@/models/projects";

export async function POST(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { id } = body;

    if (!id) {
      return NextResponse.json({ code: 400, data: null, message: "Missing project ID" }, { status: 400 });
    }

    const deletedRows = await Project.destroy({
      where: {
        id: id,
        email: email,
      },
    });

    if (deletedRows === 0) {
      return NextResponse.json({ code: 404, data: 0, message: "Project not found or not owned by user" });
    }

    return NextResponse.json({ code: 0, data: deletedRows, message: "delete success" });
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to delete project" }, { status: 500 });
  }
}
