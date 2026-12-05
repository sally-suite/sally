// generate-license.js
import fs from 'fs';
import crypto from 'crypto';
import { parseArgs } from 'node:util';

// 解析命令行参数
const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: {
    user: {
      type: 'string',
      short: 'u',
      default: 'test',
    },
    expire: {
      type: 'string',
      short: 'e',
      default: '2025-12-31',
    },
    version: {
      type: 'string',
      short: 'v',
      default: 'pro',
    },
    help: {
      type: 'boolean',
      short: 'h',
      default: false,
    },
  },
  allowPositionals: false,
});

// 显示帮助信息
if (values.help) {
  console.log(`
使用方法:
  node generate-license.js [选项]

选项:
  -u, --user <用户名>     指定用户名 (默认: test)
  -e, --expire <日期>     指定过期日期 YYYY-MM-DD (默认: 2025-12-31)
  -h, --help             显示帮助信息

示例:
  node generate-license.js -u john -e 2024-12-31
  node generate-license.js --user alice --expire 2025-06-30
  `);
  process.exit(0);
}

// 验证日期格式
function validateDate(dateString) {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(dateString)) {
    throw new Error(`日期格式错误: ${dateString}，请使用 YYYY-MM-DD 格式`);
  }

  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    throw new Error(`无效日期: ${dateString}`);
  }

  // 检查日期是否已过期
  if (date <= new Date()) {
    console.warn(`警告: 指定的过期日期 ${dateString} 已过期或为今天`);
  }

  return dateString;
}

try {
  // 验证输入参数
  const user = values.user.trim();
  if (!user) {
    throw new Error('用户名不能为空');
  }

  const expiry = validateDate(values.expire);

  // 订阅版本: trial / starter / lite / flex / pro 等，写入秘钥以便客户端展示真实版本
  const KNOWN_VERSIONS = ['trial', 'starter', 'lite', 'flex', 'pro'];
  const version = String(values.version || 'pro').trim().toLowerCase();
  if (!KNOWN_VERSIONS.includes(version)) {
    console.warn(`警告: 版本 "${version}" 不在已知列表 [${KNOWN_VERSIONS.join(', ')}] 中，仍将写入秘钥`);
  }

  // 检查私钥文件是否存在
  if (!fs.existsSync('./private.pem')) {
    throw new Error('私钥文件 private.pem 不存在，请确保文件位于当前目录');
  }

  const privateKey = fs.readFileSync('./private.pem', 'utf8');

  // 授权信息，包含到期时间
  const licenseData = {
    user: user,
    expiry: expiry,
    version: version,
    features: ['pro'],
    generated: new Date().toISOString(), // 添加生成时间
  };

  const licenseJson = JSON.stringify(licenseData);

  console.log('生成许可证信息:');
  console.log(`用户: ${user}`);
  console.log(`过期日期: ${expiry}`);
  console.log(`版本: ${version}`);
  console.log(`生成时间: ${licenseData.generated}`);
  console.log('---');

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
  const outputFile = `./license_${user}_${expiry}.txt`;
  fs.writeFileSync(outputFile, licenseKey, 'utf8');

  console.log('✅ 许可证生成成功!');
  console.log(`📁 已保存到: ${outputFile}`);
  console.log(`🔑 LICENSE_KEY: ${licenseKey}`);
} catch (error) {
  console.error('❌ 错误:', error.message);
  process.exit(1);
}
