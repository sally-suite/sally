/**
 * Get message from message table by conversation id
 */

import { NextResponse } from "next/server";
import Providers from "@/models/user_providers";

export async function POST(req: Request) {
  // const list = await user.findAll();
  const body = await req.json();

  const {
    id = ''
  } = body;

  // if (!id) {
  //   return NextResponse.json({ code: 1, data: "", message: "provider id is required" });
  // }

  const deletedRows = await Providers.destroy({
    where: {
      id: id
    }
  })
  return NextResponse.json({ code: 0, data: deletedRows, message: "delete success" });
}

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}
