const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const distDir = path.join(__dirname, '../dist');
const packDir = path.join(__dirname, '../pack');

if (!fs.existsSync(distDir)) {
  console.error(`错误：缺少 dist 目录 ${distDir}`);
  process.exit(1);
}

if (!fs.existsSync(packDir)) {
  console.log(`未找到 pack 目录，正在创建 ${packDir}`);
  fs.mkdirSync(packDir, { recursive: true });
}

// 找到所有的 dmg 文件
const files = fs.readdirSync(distDir);
const dmgFiles = files.filter(f => f.endsWith('.dmg'));

if (dmgFiles.length === 0) {
  console.log('在 dist 目录中没有找到 .dmg 文件');
  process.exit(0);
}

// 找到 pack 目录下的所有说明文件 (*.txt, *.md)
// 这里主要是确认是否有文件，打包命令中会直接用通配符
const packFiles = fs.readdirSync(packDir);
const docFiles = packFiles.filter(f => f.endsWith('.txt') || f.endsWith('.md'));

console.log('在 pack 目录中找到以下说明文件，将一并打包：\n', docFiles);

for (const dmgFile of dmgFiles) {
  const dmgPath = path.join(distDir, dmgFile);
  const destDmgPath = path.join(packDir, dmgFile);
  const basename = path.basename(dmgFile, '.dmg');
  const zipName = `${basename}.zip`;

  console.log(`正在处理 ${dmgFile}...`);

  // 1. 将 dmg 文件拷贝到 pack 目录
  fs.copyFileSync(dmgPath, destDmgPath);

  // 2. 将 dmg 文件和 pack 下的说明文件一起打包成 zip
  try {
    console.log(`正在创建压缩包 ${zipName}...`);
    // 使用 zip 命令将 dmg、txt 和 md 文件打包
    // 在 Mac 环境下一般自带 zip
    execSync(`zip -q "${zipName}" "${dmgFile}" *.txt *.md`, {
      cwd: packDir,
      stdio: 'inherit'
    });
    console.log(`打包成功: pack/${zipName}\n`);

    // 如果想要在打包完后删除拷贝过来的 dmg 文件，可以取消下面这行的注释
    fs.unlinkSync(destDmgPath);
  } catch (err) {
    console.error(`打包 ${dmgFile} 失败:`, err.message);
  }
}

console.log('全部打包完成！压缩包已生成在 pack 目录。');
