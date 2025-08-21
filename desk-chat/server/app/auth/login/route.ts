/**
 * Get message from message table by conversation id
 */

import { NextResponse } from "next/server";
import { insertAccessKey } from "@/service/access";
import { iniDatabase } from '@/service/database'
import { verifyLicense } from '@/utils/license';

export async function POST(req: Request) {
    await iniDatabase()
    const { licenseKey } = await req.json();
    // // 调用https://www.sally.bot/auth/login接口，获取token
    // const response = await fetch('https://www.sally.bot/auth/login', {
    //     method: 'POST',
    //     headers: {
    //         'Content-Type': 'application/json'
    //     },
    //     body: JSON.stringify({
    //         licenseKey
    //     })
    // });
    // const result: any = await response.json();
    // // 调用https://www.sally.bot/api/check_state接口，获取用户状态
    // if (result.code === 0) {
    //     await insertAccessKey('empty', result.data)
    //     return NextResponse.json({ code: 0, data: '', message: "" }, {
    //         status: 200,
    //         headers: {
    //             'Access-Control-Allow-Origin': '*',
    //             'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    //             'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    //         }
    //     })
    // }
    // return NextResponse.json({ code: 401, message: 'licenseKey is invalid' }, {
    //     status: 401,
    //     headers: {
    //         'Access-Control-Allow-Origin': '*',
    //         'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    //         'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    //     }
    // })
    const result = await verifyLicense(licenseKey)
    if (result.valid) {
        await insertAccessKey('empty', licenseKey)
        return NextResponse.json({ code: 0, data: '', message: "" }, {
            status: 200,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            }
        })
    }
    return NextResponse.json({ code: 401, message: result.reason || result.error }, {
        status: 401,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        }
    })
}

export async function GET(req: Request) {
    console.log(req.method)

    return NextResponse.json({ code: 0, data: '', message: "" });
}
