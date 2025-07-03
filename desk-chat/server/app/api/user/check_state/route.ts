/**
 * use in office, side
 */

import { NextResponse } from "next/server";
import { getAccessKey } from "@/service/access";

export async function POST(req: Request) {
    const token = await getAccessKey('empty');
    console.log('token', token)
    if (!token) {
        return NextResponse.json({ code: 401, data: "", message: "access key error" });
    }
    const response = await fetch('https://www.sally.bot/api/user/check_state', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({})
    });

    if (!response.ok) {
        return NextResponse.json({ code: 500, data: "", message: "internal error" });
    }
    const res = await response.json();

    return NextResponse.json(res);
}

export async function GET(request: Request) {
    return NextResponse.json({ code: 0, data: "", message: "" });
}
