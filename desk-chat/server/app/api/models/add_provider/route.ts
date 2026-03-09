/**
 * Get message from message table by conversation id
 */

import { NextResponse } from "next/server";
import Providers from "@/models/user_providers";
import { resetModelCache } from "@/service/model";
import Models, { UserModelsModel } from '@/models/user_models';

export async function POST(req: Request) {
  // const list = await user.findAll();
  const email: string = req.headers.get('email') || ''

  const body = await req.json();

  const {
    id,
    name,
    baseUrl,
    apiKey
  } = body;

  if (!apiKey) {
    return NextResponse.json({ code: 1, data: null, message: "api key is required" });
  }

  // 根据id查询是否存在
  const result = await Providers.findByPk(id);
  let providerData;
  
  if (result) {
    // 存在就更新
    await Providers.update({
      name,
      baseUrl,
      apiKey,
    }, {
      where: {
        id,
      }
    });

    await Models.update({
      apiKey,
    }, {
      where: {
        provider: id,
      }
    });

    await resetModelCache()
    
    // 重新查询获取更新后的数据
    providerData = await Providers.findByPk(id);
  } else {
    // 不存在就插入
    const created = await Providers.create({
      id,
      name,
      baseUrl,
      apiKey,
    })
    providerData = created;
  }

  // 将Sequelize实例转换为普通对象，确保包含Provider接口需要的所有字段
  const providerResponse = {
    id: providerData.id,
    name: providerData.name,
    baseUrl: providerData.baseUrl,
    apiKey: providerData.apiKey,
    siteUrl: '', // 数据库中没有这个字段，默认为空
  };

  return NextResponse.json({ code: 0, data: providerResponse, message: "" });
}

export async function GET(request: Request) {
  return NextResponse.json({ code: 0, data: "", message: "" });
}