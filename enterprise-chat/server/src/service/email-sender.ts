import nodemailer from 'nodemailer';
import Config from '../models/config';
import { getConfig, setConfig } from './config';

/** SMTP 配置（存储在 configs 表，name = SMTP_CONFIG_NAME，value 为 JSON 字符串） */
export const SMTP_CONFIG_NAME = 'notification_email_smtp';

export interface ISmtpConfig {
  /** SMTP 服务器地址，如 smtp.internal.corp */
  host: string;
  /** 端口：25 / 465 / 587 */
  port: number;
  /** 465 → true；25/587 → false（+STARTTLS 由 nodemailer 自动协商） */
  secure: boolean;
  /** 认证账号；内网免认证中继可留空 */
  user?: string;
  /** 认证密码/授权码；内网免认证中继可留空 */
  pass?: string;
  /** 发件人，如 "AI Office <ai-office@example.corp>" */
  from: string;
}

/** 通知邮件渠道总开关（configs 表，'true'/'false'，未配置默认开启） */
export const EMAIL_ENABLED_CONFIG_NAME = 'notification_email_enabled';

/** 邮件主题前缀（产品名），如【AI Office】 */
export const SUBJECT_PREFIX_CONFIG_NAME = 'notification_email_subject_prefix';
export const DEFAULT_SUBJECT_PREFIX = 'AI Office';

/** 站点域名：复用站点配置的 domain_name（管理后台「站点配置」维护） */
const DOMAIN_NAME_CONFIG_KEY = 'domain_name';

const brandCache: { baseUrl: string; subjectPrefix: string; loadedAt: number } = {
  baseUrl: '',
  subjectPrefix: '',
  loadedAt: 0,
};
const BRAND_CACHE_TTL_MS = 30_000;

/** 站点访问地址：configs(domain_name) → env APP_BASE_URL → ''（此时邮件退化为"请登录查看"） */
export async function getEmailBaseUrl(): Promise<string> {
  if (brandCache.loadedAt && Date.now() - brandCache.loadedAt < BRAND_CACHE_TTL_MS) {
    return brandCache.baseUrl;
  }
  let baseUrl = '';
  try {
    const row = await Config.findOne({ where: { name: DOMAIN_NAME_CONFIG_KEY } });
    if (row && typeof row.value === 'string' && row.value.trim()) baseUrl = row.value.trim();
  } catch {
    // configs 表不可用 → 环境变量兜底
  }
  if (!baseUrl && process.env.APP_BASE_URL) baseUrl = process.env.APP_BASE_URL.trim();
  // 去掉尾部斜杠，拼接时统一补
  baseUrl = baseUrl.replace(/\/+$/, '');
  brandCache.baseUrl = baseUrl;
  brandCache.loadedAt = Date.now();
  return baseUrl;
}

/** 邮件主题前缀（产品名）：configs 表 → 默认 'AI Office' */
export async function getEmailSubjectPrefix(): Promise<string> {
  try {
    const v = await getConfig(SUBJECT_PREFIX_CONFIG_NAME);
    if (typeof v === 'string' && v.trim()) return v.trim();
  } catch {
    // 用默认值
  }
  return DEFAULT_SUBJECT_PREFIX;
}

/** 保存邮件主题前缀（供管理后台使用） */
export async function saveEmailSubjectPrefix(subjectPrefix: string): Promise<void> {
  await setConfig(SUBJECT_PREFIX_CONFIG_NAME, subjectPrefix.trim());
}

const smtpCache: { config: ISmtpConfig | null; loadedAt: number } = {
  config: null,
  loadedAt: 0,
};
const SMTP_CACHE_TTL_MS = 30_000;

/** 读取 SMTP 配置（带短 TTL 缓存；环境变量作为兜底，便于容器化部署） */
export async function getSmtpConfig(): Promise<ISmtpConfig | null> {
  if (smtpCache.loadedAt && Date.now() - smtpCache.loadedAt < SMTP_CACHE_TTL_MS) {
    return smtpCache.config;
  }
  let config: ISmtpConfig | null = null;
  try {
    const raw = await getConfig(SMTP_CONFIG_NAME);
    if (raw && typeof raw === 'object' && raw.host) {
      config = raw as ISmtpConfig;
    }
  } catch {
    // configs 表不可用 → 尝试环境变量
  }
  if (!config && process.env.SMTP_HOST) {
    config = {
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 25),
      secure: process.env.SMTP_SECURE === 'true',
      user: process.env.SMTP_USER || undefined,
      pass: process.env.SMTP_PASS || undefined,
      from: process.env.SMTP_FROM || '',
    };
  }
  if (config && (!config.host || !config.from)) {
    config = null; // host / from 缺失视为未配置
  }
  smtpCache.config = config;
  smtpCache.loadedAt = Date.now();
  return config;
}

/** 保存 SMTP 配置并立即刷新缓存（供管理后台使用） */
export async function saveSmtpConfig(config: ISmtpConfig): Promise<void> {
  await setConfig(SMTP_CONFIG_NAME, config);
  smtpCache.config = config;
  smtpCache.loadedAt = Date.now();
}

/** 邮件渠道是否启用（管理员在后台配置；未配置默认开启） */
export async function isEmailChannelEnabled(): Promise<boolean> {
  try {
    const v = await getConfig(EMAIL_ENABLED_CONFIG_NAME);
    if (v === null || v === undefined || v === '') return true;
    return v !== false && v !== 'false';
  } catch {
    return true;
  }
}

/**
 * 邮件渠道是否可用 = 开关开启 且 SMTP 配置完整。
 * 任何一步失败都只意味着"不发邮件"，绝不影响站内通知主流程。
 */
export async function isEmailChannelAvailable(): Promise<boolean> {
  if (!(await isEmailChannelEnabled())) return false;
  return (await getSmtpConfig()) !== null;
}

function createTransport(cfg: ISmtpConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass || '' } : undefined,
    // 内网中继证书常为自签，放宽校验（可按需收紧）
    tls: { rejectUnauthorized: false },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
  });
}

export interface ISendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

/** 发送邮件；失败抛出异常（由调用方决定如何记录/重试） */
export async function sendEmail(options: ISendEmailOptions): Promise<{ messageId: string }> {
  const cfg = await getSmtpConfig();
  if (!cfg) {
    throw new Error('SMTP is not configured');
  }
  const transporter = createTransport(cfg);
  const info = await transporter.sendMail({
    from: cfg.from,
    to: Array.isArray(options.to) ? options.to.join(', ') : options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
  });
  return { messageId: info.messageId };
}

/** 校验 SMTP 连通性（verify 不实际发信） */
export async function verifySmtp(): Promise<void> {
  const cfg = await getSmtpConfig();
  if (!cfg) {
    throw new Error('SMTP is not configured');
  }
  await createTransport(cfg).verify();
}
