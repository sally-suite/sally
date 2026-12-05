import Config, { ConfigModel } from '../models/config';

// 创建一个 Map 用于缓存
const configCache = new Map<string, ConfigModel>();

export const getConfig = async (name: string): Promise<any> => {
    // 检查缓存中是否已有该配置
    if (configCache.has(name)) {
        const cacheResult = configCache.get(name);
        return JSON.parse(cacheResult.value);
    }

    // 从数据库中获取配置
    const result = await Config.findOne({
        where: {
            name: name
        }
    });

    // 如果获取到了配置，则将其缓存起来
    if (result) {
        configCache.set(name, result);
        return JSON.parse(result.value);
    }

    return null;
}

/**
 * 写入（upsert）一条配置并失效内存缓存。
 * 注意：直接操作 Config 模型（如 /api/admin/config 路由）不会清缓存，
 * 新代码应统一走本函数，避免读到旧值。
 */
export const setConfig = async (name: string, value: any): Promise<void> => {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    const existing = await Config.findOne({ where: { name } });
    if (existing) {
        await existing.update({ value: serialized });
    } else {
        await Config.create({ name, value: serialized } as any);
    }
    configCache.delete(name);
}

/**
 * 移除一条配置并失效内存缓存。
 */
export const removeConfig = async (name: string): Promise<void> => {
    await Config.destroy({ where: { name } });
    configCache.delete(name);
}
