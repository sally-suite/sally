import { NextResponse } from "next/server";
import { IChatRequest } from "@/types/chat";
import { chatProxy, chatStreamProxy } from "@/llm/chat_proxy";
import { getModelConfig } from "@/service/model";
import { getOpenaiInstance } from "@/service/openai";
import { buildModelOptions } from "@/llm/model-config";

export const maxDuration = 120;
export async function POST(request: Request) {
  const body = await request.json();

  const { agent, messages, model, provider, tools, temperature, max_tokens, stream, response_format, enable_thinking, ...rest
  } = body as IChatRequest;
  const config = await getModelConfig(provider, model);
  const openaiInstance = await getOpenaiInstance(config.apiKey, config.baseUrl);

  // 根据 provider 和 model 构建最终请求参数（处理 enable_thinking 等差异）
  const modelOptions = buildModelOptions(provider, model, {
    temperature,
    max_tokens,
    enable_thinking,
  });
  console.log('modelOptions', modelOptions);

  // tools can not be empty array []
  if (stream) {
    return chatStreamProxy({ messages, model, tools, response_format, ...modelOptions } as IChatRequest, openaiInstance);
  }
  const result = await chatProxy({ messages, model, tools, response_format, ...modelOptions } as IChatRequest, openaiInstance);

  return NextResponse.json(result);
}

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}
