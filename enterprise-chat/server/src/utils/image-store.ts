/**
 * image-store.ts — 服务器端图片存储器（对标前端 packages/chat-list/utils/image.ts）
 *
 * 职责:
 *   - 对图片内容做 hash，实现去重（同名文件 = 同内容，跨文档/跨运行天然去重）
 *   - 将图片写入目标目录（一般是 docx 的同名文件夹），返回相对项目根目录的引用路径
 *   - 单次转换内用内存 Map 去重，避免重复磁盘 IO
 * @module utils/image-store
 */

import fsSync from 'fs';
import path from 'path';
import crypto from 'crypto';

/** 生成图片内容 hash：长度 + sha1 前 12 位，碰撞概率可忽略。 */
export function makeImageHash(buffer: Buffer): string {
  return `${buffer.length}_${crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 12)}`;
}

/** 根据扩展名推断 MIME（用于 onProcessImage 回调透传）。 */
export function imageExtensionToMimeType(ext: string): string {
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    bmp: 'image/bmp',
    webp: 'image/webp',
    emf: 'image/x-emf',
    wmf: 'image/x-wmf',
  };
  return map[ext.toLowerCase()] || 'image/png';
}

export interface ImageStore {
  /**
   * 保存图片（内容去重），返回相对 `basePath` 的引用路径。
   * @param buffer 图片二进制内容
   * @param ext 扩展名（不含点，如 "png" / "jpeg"）
   */
  save(buffer: Buffer, ext: string): Promise<string>;
}

/**
 * 创建一个图片存储器。
 *
 * @param imagesDir 图片落盘目录（绝对路径，如 /root/报告/）
 * @param basePath 引用路径的目录前缀（相对项目根，如 "报告" 或 ""），
 *                 返回的路径形如 "报告/<hash>.png" 或 "<hash>.png"
 */
export function createImageStore(imagesDir: string, basePath = ''): ImageStore {
  // 单次解析内的内存去重: hash -> 引用路径
  const memoryCache = new Map<string, string>();

  return {
    async save(buffer: Buffer, ext: string): Promise<string> {
      const normalizedExt = (ext || 'png').toLowerCase().replace(/^\./, '');
      const hash = makeImageHash(buffer);

      const cached = memoryCache.get(hash);
      if (cached) return cached;

      // hash 即文件名: 已存在的同名文件必然同内容，直接复用（跨文档/跨运行去重）
      const fileName = `${hash}.${normalizedExt === 'jpeg' ? 'jpg' : normalizedExt}`;
      const filePath = path.join(imagesDir, fileName);
      if (!fsSync.existsSync(filePath)) {
        fsSync.mkdirSync(imagesDir, { recursive: true });
        // 先写临时文件再 rename，避免并发读到半张图
        const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
        fsSync.writeFileSync(tmpPath, buffer);
        fsSync.renameSync(tmpPath, filePath);
      }

      const relativePath = basePath
        ? `${basePath.split(path.sep).join('/')}/${fileName}`
        : fileName;
      memoryCache.set(hash, relativePath);
      return relativePath;
    },
  };
}
