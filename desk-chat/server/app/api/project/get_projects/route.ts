import { NextResponse } from "next/server";
import Project from "@/models/projects";

export async function POST(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
  }

  try {
    let body = {};
    try {
      body = await req.json();
    } catch (e) {
      // Body might be empty
    }
    const { limit = 9999, offset = 0 } = (body || {}) as any;

    const list = await Project.findAll({
      where: { email },
      order: [["createdAt", "DESC"]],
      limit,
      offset,
    });

    return NextResponse.json({ code: 0, data: list, message: "" });
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to fetch projects" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || '';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const list = await Project.findAll({
      where: { email },
      order: [["createdAt", "DESC"]],
    });

    return NextResponse.json({ code: 0, data: list, message: "" });
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to fetch projects" }, { status: 500 });
  }
}
