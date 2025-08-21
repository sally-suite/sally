import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export function verifyLicense(licenseKey) {
  try {
    const [dataB64, signB64] = licenseKey.split('.');
    const licenseJson = Buffer.from(dataB64, 'base64');
    const signature = Buffer.from(signB64, 'base64');
    // 读取公钥
    const serverDir = process.env.SERVER_DIR;
    const publicKeyPath = path.join(serverDir, 'public.pem');
    console.log('publicKeyPath', publicKeyPath);
    const publicKey = fs.readFileSync(publicKeyPath, 'utf8');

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

    return { valid: true, data };
  } catch (e) {
    console.error('License verification error:', e);
    return { valid: false, error: e.message };
  }
}
