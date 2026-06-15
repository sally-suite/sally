import { NextResponse } from "next/server";
import UserSkill from "@/models/user_skills";

export async function POST(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized: Missing email header" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { name, type, displayName, description, instruction } = body;

    if (!name) {
      return NextResponse.json({ code: 400, data: null, message: "Missing skill name" }, { status: 400 });
    }

    const existingSkill = await UserSkill.findOne({
      where: { email, name }
    });

    if (existingSkill) {
      await existingSkill.update({
        type,
        displayName,
        description,
        instruction
      });
      return NextResponse.json({ code: 0, data: existingSkill, message: "Skill updated successfully" });
    } else {
      const skill = await UserSkill.create({
        name,
        type,
        displayName,
        description,
        instruction,
        email
      });
      return NextResponse.json({ code: 0, data: skill, message: "Skill created successfully" });
    }
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to save skill" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}
