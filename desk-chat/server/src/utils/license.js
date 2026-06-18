import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { PUBLIC_KEY } from '../constants/public-key';

export function verifyLicense(licenseKey) {
  try {
    const [dataB64, signB64] = licenseKey.split('.');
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
