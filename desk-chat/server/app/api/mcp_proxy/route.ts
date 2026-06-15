import { NextResponse } from "next/server";

export const maxDuration = 60;

function parseJsonRpcFromSse(text: string, requestId: string): any {
  const events = text.split("\n\n");

  for (const eventBlock of events) {
    const lines = eventBlock.split("\n");
    const dataLines = lines
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .filter(Boolean);

    if (dataLines.length === 0) continue;
    const dataText = dataLines.join("\n");
    if (dataText === "[DONE]") continue;

    try {
      const parsed = JSON.parse(dataText);
      if (!parsed || parsed.jsonrpc !== "2.0") continue;
      if (
        parsed.id !== undefined &&
        parsed.id !== null &&
        String(parsed.id) !== String(requestId)
      ) {
        continue;
      }
      return parsed;
    } catch {
      // ignore non-JSON data frames
    }
  }

  throw new Error(`Invalid SSE JSON-RPC response: ${text.slice(0, 300)}`);
}

export async function POST(request: Request) {
  try {
    const { url, body, headers: forwardHeaders } = await request.json();

    if (!url || !body) {
      return NextResponse.json(
        { error: { code: -1, message: "Missing url or body" } },
        { status: 400 }
      );
    }

    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json",
      ...(forwardHeaders || {}),
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        const text = await response.text();
        return NextResponse.json(
          { error: { code: response.status, message: `Upstream error: ${text}` } },
          { status: 502 }
        );
      }

      const contentType = String(response.headers.get("content-type") || "").toLowerCase();
      let data: any;

      if (contentType.includes("text/event-stream")) {
        const text = await response.text();
        data = parseJsonRpcFromSse(text, body.id);
      } else {
        data = await response.json();
      }

      return NextResponse.json(data);
    } finally {
      clearTimeout(timer);
    }
  } catch (err: any) {
    if (err?.name === "AbortError") {
      return NextResponse.json(
        { error: { code: -1, message: "Request timed out after 30s" } },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { error: { code: -1, message: err?.message || "Proxy error" } },
      { status: 500 }
    );
  }
}
