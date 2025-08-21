// generate-license.js
import fs from 'fs';
import crypto from 'crypto';

const privateKey = fs.readFileSync('./private.pem', 'utf8');

// 授权信息，包含到期时间
const licenseData = {
  user: '15100321878',
  expiry: '2025-10-21', // YYYY-MM-DD
  features: ['pro'],
};

const licenseJson = JSON.stringify(licenseData);

// 用私钥签名
const signature = crypto.sign('sha256', Buffer.from(licenseJson), {
  key: privateKey,
  padding: crypto.constants.RSA_PKCS1_PADDING,
});

// License Key = 数据 + 签名
const licenseKey =
  Buffer.from(licenseJson).toString('base64') +
  '.' +
  signature.toString('base64');

// 输出 License Key 到文件
fs.writeFileSync('./license.txt', licenseKey, 'utf8');

console.log('LICENSE_KEY:', licenseKey);
