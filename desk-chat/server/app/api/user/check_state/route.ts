/**
 * use in office, side
 */

import { NextResponse } from "next/server";
// import { getAccessKey } from "@/service/access";
import { iniDatabase } from "@/service/database";
import { getAccessKey } from "@/service/access";
import { verifyLicense } from '@/utils/license';

let checkResponseCache: any = null;

export async function POST(req: Request) {
    // const token = await getAccessKey('empty');
    // if (!token) {
    //     return NextResponse.json({ code: 401, data: "", message: "access key error" });
    // }
    // const response = await fetch('https://www.sally.bot/api/user/check_state', {
    //     method: 'POST',
    //     headers: {
    //         'Content-Type': 'application/json',
    //         'Authorization': `Bearer ${token}`
    //     },
    //     body: JSON.stringify({})
    // });

    // if (!response.ok) {
    //     return NextResponse.json({ code: 500, data: "", message: "internal error" });
    // }
    // const res = await response.json();


    // await iniDatabase()
    // return NextResponse.json({
    //     code: 0,
    //     data: {
    //         type: 1,
    //         state: 'paid',
    //         email: 'anonym@desk.chat',
    //         version: 'forever',
    //         interval: 'day',
    //         points: 999999,
    //         exp: Date.now() + 999999999
    //     }
    // });

    if (checkResponseCache) {
        return NextResponse.json({
            code: 0,
            data: checkResponseCache
        });
    }

    await iniDatabase();
    const token = await getAccessKey('empty');
    if (!token) {
        return NextResponse.json({ code: 401, data: "", message: "access key error" });
    }
    const result = await verifyLicense(token);
    if (result.valid) {
        checkResponseCache = {
            type: 1,
            state: 'paid',
            email: 'anonym@desk.chat',
            version: 'forever',
            interval: 'day',
            points: 999999,
            exp: Date.now() + 999999999,
            key: token
        }
        return NextResponse.json({
            code: 0,
            data: checkResponseCache
        });
    }
    // return 401
    return NextResponse.json({ code: 401, data: "", message: result.reason }, {
        status: 401
    });
}

export async function GET(request: Request) {
    return NextResponse.json({ code: 0, data: "", message: "" });
}
