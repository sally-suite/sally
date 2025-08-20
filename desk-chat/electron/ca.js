const { execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');

const { app } = require('electron');

function getCertificatesPath() {
  const serverDir = app.isPackaged
    ? path.join(process.resourcesPath, 'server')
    : path.join(__dirname, '../server');
  return path.join(serverDir, 'certificates');
}

function getRootCAPath() {
  return path.join(getCertificatesPath(), 'rootCA.pem');
}

/**
 * 检查 rootCA 是否已经被系统信任
 * 方法：尝试访问 https://localhost ，如果证书错误说明未安装
 */
function isRootCAInstalled() {
  return new Promise((resolve) => {
    const options = {
      hostname: 'localhost',
      port: 443,
      method: 'GET',
      rejectUnauthorized: true, // 强制检查证书
    };

    const req = https.request(options, (res) => {
      res.on('data', () => {});
      res.on('end', () => resolve(true)); // 请求成功，说明证书已信任
    });

    req.on('error', () => resolve(false)); // 有错误，说明未信任
    req.end();
  });
}

/**
 * 安装 rootCA.pem 到系统信任库
 */
function installRootCA() {
  const caPath = getRootCAPath();
  if (!fs.existsSync(caPath)) {
    console.error('❌ rootCA.pem not found:', caPath);
    return;
  }

  const platform = os.platform();

  try {
    if (platform === 'darwin') {
      // macOS
      execSync(
        `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "${caPath}"`,
        { stdio: 'inherit' }
      );
      console.log('✅ Installed rootCA on macOS');
    } else if (platform === 'win32') {
      // Windows
      execSync(`certutil -addstore -f "Root" "${caPath}"`, {
        stdio: 'inherit',
      });
      console.log('✅ Installed rootCA on Windows');
    } else {
      // Linux (Debian/Ubuntu/Fedora/RHEL)
      const destPath = `/usr/local/share/ca-certificates/rootCA.crt`;
      fs.copyFileSync(caPath, destPath);
      execSync(`sudo update-ca-certificates`, { stdio: 'inherit' });
      console.log('✅ Installed rootCA on Linux');
    }
  } catch (err) {
    console.error('❌ Failed to install rootCA:', err.message);
  }
}

/**
 * 主函数：检测并安装 rootCA
 */
async function ensureRootCAInstalled() {
  const already = await isRootCAInstalled();
  if (already) {
    console.log('🔒 Root CA already installed');
    return;
  }

  console.log('⚠️ Root CA not trusted yet, installing...');
  installRootCA();
}

module.exports = {
  ensureRootCAInstalled,
};
