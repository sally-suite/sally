import { Op } from 'sequelize';
import ErrorLog from '../models/error_logs';
import { sanitizeBody } from './audit-log';

/**
 * 服务端异常日志服务。
 *
 * 写入必须是"尽力而为"：任何写库失败都不允许影响业务请求，
 * 因此所有入口都吞掉异常（仅打 console.error）。
 */

/** 错误消息 / stack 的最大存储长度，超长截断。 */
const MAX_TEXT_LENGTH = 4000;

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
        // 复用审计日志的脱敏逻辑（apiKey/password/token 等替换为 ***），并截断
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

/** 清理 N 天前的异常日志，防止表无限膨胀。由 app.ts 每天定时调用。 */
export async function cleanupOldErrors(days = 30): Promise<void> {
  try {
    const before = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    await ErrorLog.destroy({ where: { createdAt: { [Op.lt]: before } } as any });
  } catch (err) {
    console.error('[error-log] Failed to cleanup old error logs:', err);
  }
}