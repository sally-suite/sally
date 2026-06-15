import { NextResponse } from "next/server";
import UserSkill from "@/models/user_skills";

export async function POST(req: Request) {
  const email: string = req.headers.get('user-email') || req.headers.get('email') || 'empty';

  if (!email) {
    return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
  }

  try {
    let body: any = {};
    try {
      body = await req.json();
    } catch (e) {
      return NextResponse.json({ code: 400, data: null, message: "Invalid request body" }, { status: 400 });
    }
    const { type } = body;

    const whereClause: any = { email };
    if (type) {
      whereClause.type = type;
    }

    const list = await UserSkill.findAll({
      where: whereClause,
      order: [["createdAt", "DESC"]],
    });

    return NextResponse.json({ code: 0, data: list, message: "" });
  } catch (error: any) {
    return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to fetch skills" }, { status: 500 });
  }
}

// export async function GET(req: Request) {
//   const email: string = req.headers.get('user-email') || req.headers.get('email') || '';

//   if (!email) {
//     return NextResponse.json({ code: 401, data: null, message: "Unauthorized" }, { status: 401 });
//   }

//   try {
//     const { searchParams } = new URL(req.url);
//     const type = searchParams.get('type');

//     const whereClause: any = { email };
//     if (type) {
//       whereClause.type = type;
//     }

//     const list = await UserSkill.findAll({
//       where: whereClause,
//       order: [["createdAt", "DESC"]],
//     });

//     return NextResponse.json({ code: 0, data: list, message: "" });
//   } catch (error: any) {
//     return NextResponse.json({ code: 500, data: null, message: error.message || "Failed to fetch skills" }, { status: 500 });
//   }
// }

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}

