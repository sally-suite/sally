/**
 * use in office, side
 */

import { NextResponse } from "next/server";
// import { getAccessKey } from "@/service/access";
import { iniDatabase } from "@/service/database";
import { getAccessKey } from "@/service/access";
import { verifyLicense } from '@/utils/license';

interface LicenseCache {
    data: any;
    expiresAt: number; // 使用License的实际过期时间
}

let licenseCache: LicenseCache | null = null;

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

    if (licenseCache && Date.now() < licenseCache.expiresAt) {
        return NextResponse.json({
            code: 0,
            data: licenseCache.data,
            cached: true
        });
    }

    await iniDatabase();
    const token = await getAccessKey('empty');
    if (!token) {
        return NextResponse.json({ code: 401, data: "", message: "access key error" });
    }

    const result = await verifyLicense(token);

    if (result.valid) {
        // 更新缓存，使用License的实际过期时间
        licenseCache = {
            data: {
                type: 1,
                state: 'paid',
                email: 'anonym@desk.chat',
                version: 'forever',
                interval: 'day',
                points: 999999,
                exp: Date.now() + 999999999,
                key: token
            },
            expiresAt: result.expiry || (Date.now() + 24 * 60 * 60 * 1000 * 30) // 如果没有提供expiry，默认缓存一天
        };
        return NextResponse.json({
            code: 0,
            data: licenseCache.data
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
