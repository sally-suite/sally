import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { PUBLIC_KEY } from '../constants/public-key';

export function verifyLicense(licenseKey) {
  try {
    if (!licenseKey || typeof licenseKey !== 'string') {
      return { valid: false, reason: 'Invalid license key: key must be a non-empty string' };
    }

    const parts = licenseKey.split('.');
    if (parts.length !== 2) {
      return { valid: false, reason: 'Invalid license key format: expected <data>.<signature> (RSA offline key)' };
    }

    const [dataB64, signB64] = parts;
    if (!dataB64 || !signB64) {
      return { valid: false, reason: 'Invalid license key: missing data or signature part' };
    }

    const licenseJson = Buffer.from(dataB64, 'base64');
    const signature = Buffer.from(signB64, 'base64');

    const publicKey = PUBLIC_KEY;

    // 验证签名
    const isValid = crypto.verify(
      'sha256',
      licenseJson,
      { key: publicKey, padding: crypto.constants.RSA_PKCS1_PADDING },
      signature
    );

    if (!isValid) {
      return { valid: false, reason: 'Signature verification failed' };
    }

    // 解析数据
    const data = JSON.parse(licenseJson);

    // 判断是否过期
    const now = new Date();
    const expiry = new Date(data.expiry);
    if (now > expiry) {
      return { valid: false, reason: 'License expired', data };
    }

    return { valid: true, data, expiry: expiry.getTime() };
  } catch (e) {
    console.error('License verification error:', e);
    return { valid: false, error: e.message };
  }
}

/**
 * Resolve the subscription version from license data.
 * Prefers the `version` field (written by generate-license.mjs -v),
 * falls back to the legacy features-based derivation.
 */
export function getLicenseVersion(licenseData) {
  if (!licenseData) return 'basic';
  const v = licenseData.version;
  if (v && typeof v === 'string' && v.trim()) {
    return v.trim().toLowerCase();
  }
  return licenseData.features?.includes('pro') ? 'pro' : 'basic';
}
