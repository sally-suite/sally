const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const osType = process.argv[2];
if (osType !== 'mac' && osType !== 'windows') {
  console.error("请指定操作系统参数：'mac' 或 'windows' (例如：node script/pack.js mac)");
  process.exit(1);
}

const pkg = require('../package.json');
const productName = (pkg.build && pkg.build.productName) || 'Sally';
// 压缩包按目标平台命名，不含版本号：Sally-macOS-universal.zip / Sally-windows-x64.zip
// 这样站点可以用 GitHub 的 releases/latest/download/<asset> 永久链接，发版后无需更新
const platformTag = osType === 'mac' ? 'macOS-universal' : 'windows-x64';
const zipName = `${productName}-${platformTag}.zip`;

const distDir = path.join(__dirname, '../dist');
const packOsDir = path.join(__dirname, `../pack/${osType}`);

// 根据操作系统区分目标扩展名
const targetExt = osType === 'mac' ? '.dmg' : '.exe';

if (!fs.existsSync(distDir)) {
  console.error(`错误：缺少 dist 目录 ${distDir}`);
  process.exit(1);
}

if (!fs.existsSync(packOsDir)) {
  console.log(`未找到 ${packOsDir} 目录，正在创建...`);
  fs.mkdirSync(packOsDir, { recursive: true });
}

// 找到所有的目标安装包文件
const files = fs.readdirSync(distDir);
const appFiles = files.filter(f => f.endsWith(targetExt));

if (appFiles.length === 0) {
  console.log(`在 dist 目录中没有找到 ${targetExt} 文件`);
  process.exit(0);
}

// 找到 pack 对应系统目录下的说明文件
const packFiles = fs.readdirSync(packOsDir);
const docFiles = packFiles.filter(f => f.endsWith('.txt') || f.endsWith('.md'));

console.log(`在 pack/${osType} 目录中找到以下说明文件，将一并打包：\n`, docFiles);

for (const appFile of appFiles) {
  const appPath = path.join(distDir, appFile);
  const destAppPath = path.join(packOsDir, appFile);

  console.log(`正在处理 ${appFile}...`);

  // 0. 如果已存在同名 zip 文件，先删除（避免更新模式下残留旧文件）
  const destZipPath = path.join(packOsDir, zipName);
  if (fs.existsSync(destZipPath)) {
    fs.unlinkSync(destZipPath);
    console.log(`已删除旧的压缩包 ${zipName}`);
  }

  // 1. 将安装包文件拷贝到 pack/${osType} 目录
  fs.copyFileSync(appPath, destAppPath);

  // 2. 将安装包文件和说明文件一起打包成 zip（zip 名与安装包内名解耦，按平台命名）
  try {
    console.log(`正在创建压缩包 ${zipName}...`);

    // 判断执行环境
    const isWin = process.platform === 'win32';

    if (isWin) {
      // Windows - 使用 PowerShell Compress-Archive 进行打包
      const psFiles = [`'${appFile}'`, ...docFiles.map(f => `'${f}'`)].join(', ');
      execSync(`powershell.exe -nologo -noprofile -command "Compress-Archive -Path ${psFiles} -DestinationPath '${zipName}' -Force"`, {
        cwd: packOsDir,
        stdio: 'inherit'
      });
    } else {
      // Mac / Linux - 使用 zip 命令
      const docFilesArgs = docFiles.map(f => `"${f}"`).join(' ');
      const filesToPackage = docFiles.length > 0 ? `"${appFile}" ${docFilesArgs}` : `"${appFile}"`;
      
      execSync(`zip -q "${zipName}" ${filesToPackage}`, {
        cwd: packOsDir,
        stdio: 'inherit'
      });
    }
    
    console.log(`打包成功: pack/${osType}/${zipName}\n`);
    
    // 打包完毕后删除拷贝过来的原始按安装包文件
    fs.unlinkSync(destAppPath);
  } catch (err) {
    console.error(`打包 ${appFile} 失败:`, err.message);
  }
}

console.log('全部打包完成！');
