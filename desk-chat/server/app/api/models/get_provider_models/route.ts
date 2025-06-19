/**
 * Get message from message table by conversation id
 */

import { NextResponse } from "next/server";
import Models from "@/models/user_models";
import { ProviderBaseUrl } from "@/constants/llm-model";
import OpenAI from "openai";
import UserProviders from "@/models/user_providers";

export async function POST(req: Request) {
  const body = await req.json();
  const { providerId } = body;

  const result = await UserProviders.findOne({
    where: {
      id: providerId
    }
  })
  if (!result) {
    return NextResponse.json({ code: 0, data: [], message: "Provider not found" });
  }
  const openai = new OpenAI({
    apiKey: result.apiKey,
    baseURL: result.baseUrl
  });

  const list = await openai.models.list();
  return NextResponse.json({ code: 0, data: list.data, message: "" });
}

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}
