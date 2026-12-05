import { Op } from 'sequelize';
import ErrorLog from '../models/error_logs';

/**
 * 服务端异常日志服务（桌面版）。
 *
 * 写入必须是"尽力而为"：任何写库失败都不允许影响业务请求，
 * 因此所有入口都吞掉异常（仅打 console.error）。
 */

/** 错误消息 / stack 的最大存储长度，超长截断。 */
const MAX_TEXT_LENGTH = 4000;

/** 请求体脱敏：apiKey / password / token 等字段值替换为 *** */
function sanitizeBody(body: any): any {
  if (body === null || body === undefined) return body;
  if (Array.isArray(body)) return body.map((item) => sanitizeBody(item));
  if (typeof body === 'object') {
    const out: Record<string, any> = {};
    for (const [key, value] of Object.entries(body)) {
      out[key] = /key|token|password|secret|authorization/i.test(key)
        ? '***'
        : sanitizeBody(value);
    }
    return out;
  }
  return body;
}

function truncate(value: any, max = MAX_TEXT_LENGTH): string | null {
  if (value === undefined || value === null) return null;
  const str = typeof value === 'string' ? value : String(value);
  return str.length > max ? str.slice(0, max) + '…[truncated]' : str;
}

export interface ErrorLogEntry {
  requestId?: string;
  email?: string;
  method: string;
  path: string;
  statusCode: number;
  error?: any;
  requestBody?: any;
  ip?: string;
  userAgent?: string;
}

/** 写入一条异常日志（尽力而为，失败只打日志）。 */
export async function recordErrorLog(entry: ErrorLogEntry): Promise<void> {
  try {
    let requestBody: string | null = null;
    if (entry.requestBody !== undefined && entry.requestBody !== null) {
      try {
        requestBody = truncate(JSON.stringify(sanitizeBody(entry.requestBody)));
      } catch {
        requestBody = '[unserializable]';
      }
    }
    const err = entry.error;
    await ErrorLog.create({
      requestId: entry.requestId || '',
      email: entry.email || '',
      method: entry.method,
      path: entry.path,
      statusCode: entry.statusCode || 500,
      errorMessage: truncate(
        err instanceof Error ? err.message : err ? String(err) : null
      ),
      errorStack: truncate(err instanceof Error ? err.stack : null),
      requestBody,
      ip: entry.ip || '',
      userAgent: (entry.userAgent || '').slice(0, 500),
    } as any);
  } catch (err) {
    console.error('[error-log] Failed to record error log:', err);
  }
}

/** 清理 N 天前的异常日志，防止表无限膨胀。 */
export async function cleanupOldErrors(days = 30): Promise<void> {
  try {
    const before = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    await ErrorLog.destroy({ where: { createdAt: { [Op.lt]: before } } as any });
  } catch (err) {
    console.error('[error-log] Failed to cleanup old error logs:', err);
  }
}
