import { Op, fn, col } from 'sequelize';
import UsageLog from '../models/usage_logs';

export interface RecordUsageParams {
  email: string;
  provider: string;
  model: string;
  agent?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  latencyMs?: number;
  stream?: boolean;
  status?: string;
}

/**
 * Persist a single LLM usage record. Never throws — usage tracking must not
 * break the chat proxy request.
 */
export async function recordUsage(params: RecordUsageParams) {
  try {
    const {
      email,
      provider,
      model,
      agent,
      promptTokens = 0,
      completionTokens = 0,
      totalTokens,
      latencyMs,
      stream = false,
      status = 'success',
    } = params;

    await UsageLog.create({
      email,
      provider,
      model,
      agent,
      promptTokens,
      completionTokens,
      totalTokens: totalTokens || promptTokens + completionTokens,
      latencyMs,
      stream,
      status,
    });
  } catch (e) {
    console.error('Failed to record usage:', e);
  }
}

/** Where clause limited to the last N days, optionally filtered by user email. */
function whereLastDays(days: number, email?: string) {
  const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return {
    createdAt: { [Op.gte]: from },
    ...(email ? { email } : {}),
  };
}

/**
 * Aggregate usage stats over the last N days (optionally for a single user):
 *  - totals: overall sums
 *  - trend: per-day token/call series
 *  - byModel: tokens/calls grouped by (provider, model)
 *  - byUser: tokens/calls grouped by user email
 */
export async function getUsageStats(days = 30, email?: string) {
  const where = whereLastDays(days, email);

  const [totalsRaw, trend, byModel, byUser]: any[] = await Promise.all([
    UsageLog.findAll({
      attributes: [
        [fn('COALESCE', fn('SUM', col('total_tokens')), 0), 'tokens'],
        [fn('COALESCE', fn('SUM', col('prompt_tokens')), 0), 'prompt_tokens'],
        [fn('COALESCE', fn('SUM', col('completion_tokens')), 0), 'completion_tokens'],
        [fn('COUNT', col('id')), 'calls'],
        [fn('COUNT', fn('DISTINCT', col('email'))), 'users'],
        [fn('COALESCE', fn('AVG', col('latency_ms')), 0), 'avg_latency'],
      ],
      where,
      raw: true,
    }),
    UsageLog.findAll({
      attributes: [
        [fn('date_trunc', 'day', col('created_at')), 'day'],
        [fn('COALESCE', fn('SUM', col('total_tokens')), 0), 'tokens'],
        [fn('COUNT', col('id')), 'calls'],
      ],
      where,
      group: [fn('date_trunc', 'day', col('created_at'))],
      order: [[fn('date_trunc', 'day', col('created_at')), 'ASC']],
      raw: true,
    }),
    UsageLog.findAll({
      attributes: [
        'model',
        'provider',
        [fn('COALESCE', fn('SUM', col('total_tokens')), 0), 'tokens'],
        [fn('COUNT', col('id')), 'calls'],
      ],
      where,
      group: ['model', 'provider'],
      order: [[fn('SUM', col('total_tokens')), 'DESC']],
      limit: 20,
      raw: true,
    }),
    UsageLog.findAll({
      attributes: [
        'email',
        [fn('COALESCE', fn('SUM', col('total_tokens')), 0), 'tokens'],
        [fn('COUNT', col('id')), 'calls'],
      ],
      where,
      group: ['email'],
      order: [[fn('SUM', col('total_tokens')), 'DESC']],
      limit: 20,
      raw: true,
    }),
  ]);

  const totals = Array.isArray(totalsRaw) && totalsRaw.length ? totalsRaw[0] : null;

  return {
    days,
    email: email || null,
    totals: totals
      ? {
          tokens: Number(totals.tokens) || 0,
          prompt_tokens: Number(totals.prompt_tokens) || 0,
          completion_tokens: Number(totals.completion_tokens) || 0,
          calls: Number(totals.calls) || 0,
          users: Number(totals.users) || 0,
          avg_latency: Math.round(Number(totals.avg_latency) || 0),
        }
      : { tokens: 0, prompt_tokens: 0, completion_tokens: 0, calls: 0, users: 0, avg_latency: 0 },
    trend: trend.map((t: any) => ({
      day: t.day,
      tokens: Number(t.tokens) || 0,
      calls: Number(t.calls) || 0,
    })),
    byModel: byModel.map((m: any) => ({
      model: m.model,
      provider: m.provider,
      tokens: Number(m.tokens) || 0,
      calls: Number(m.calls) || 0,
    })),
    byUser: byUser.map((u: any) => ({
      email: u.email,
      tokens: Number(u.tokens) || 0,
      calls: Number(u.calls) || 0,
    })),
  };
}

/** Recent usage log rows (for the detail table), optionally filtered by user. */
export async function getUsageLogs(offset = 0, limit = 50, email?: string) {
  const { rows, count } = await UsageLog.findAndCountAll({
    where: email ? { email } : {},
    order: [['createdAt', 'DESC']],
    limit: Math.min(Math.max(1, Number(limit) || 50), 200),
    offset: Math.max(0, Number(offset) || 0),
  });
  return { list: rows, total: count };
}

/** Distinct user emails that have usage records, for the user filter dropdown. */
export async function getUsageUsers() {
  const rows: any[] = await UsageLog.findAll({
    attributes: [[fn('DISTINCT', col('email')), 'email']],
    order: [['email', 'ASC']],
    raw: true,
  });
  return rows.map((r) => r.email).filter(Boolean);
}
