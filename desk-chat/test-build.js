#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

console.log('🔍 检查 Electron 打包配置...\n');

// 检查必要文件
const requiredFiles = ['package.json', 'index.js', 'server/package.json'];

const optionalFiles = [
  'assets/icon.icns',
  'assets/icon.ico',
  'assets/icon.png',
  'assets/entitlements.mac.plist',
];

console.log('✅ 检查必要文件:');
let allRequired = true;
requiredFiles.forEach((file) => {
  if (fs.existsSync(file)) {
    console.log(`  ✓ ${file}`);
  } else {
    console.log(`  ✗ ${file} (缺失)`);
    allRequired = false;
  }
});

console.log('\n📋 检查可选文件:');
optionalFiles.forEach((file) => {
  if (fs.existsSync(file)) {
    console.log(`  ✓ ${file}`);
  } else {
    console.log(`  - ${file} (可选)`);
  }
});

// 检查 package.json 配置
console.log('\n⚙️  检查 package.json 配置:');
try {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

  if (pkg.main) {
    console.log(`  ✓ main: ${pkg.main}`);
  } else {
    console.log('  ✗ 缺少 main 字段');
    allRequired = false;
  }

  if (pkg.build) {
    console.log('  ✓ build 配置存在');
    if (pkg.build.appId) {
      console.log(`    ✓ appId: ${pkg.build.appId}`);
    }
    if (pkg.build.productName) {
      console.log(`    ✓ productName: ${pkg.build.productName}`);
    }
  } else {
    console.log('  ✗ 缺少 build 配置');
    allRequired = false;
  }

  if (pkg.devDependencies && pkg.devDependencies['electron-builder']) {
    console.log(
      `  ✓ electron-builder: ${pkg.devDependencies['electron-builder']}`
    );
  } else {
    console.log('  ✗ 缺少 electron-builder 依赖');
    allRequired = false;
  }
} catch (error) {
  console.log('  ✗ 无法读取 package.json');
  allRequired = false;
}

// 检查打包脚本
console.log('\n📜 可用的打包脚本:');
try {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const buildScripts = Object.keys(pkg.scripts || {}).filter(
    (script) => script.includes('build') || script.includes('dist')
  );

  if (buildScripts.length > 0) {
    buildScripts.forEach((script) => {
      console.log(`  • npm run ${script}`);
    });
  } else {
    console.log('  ✗ 没有找到打包脚本');
  }
} catch (error) {
  console.log('  ✗ 无法读取脚本配置');
}

// 总结
console.log('\n' + '='.repeat(50));
if (allRequired) {
  console.log('🎉 配置检查通过！可以开始打包了。');
  console.log('\n推荐的打包步骤:');
  console.log('1. npm install');
  console.log('2. npm run install:server');
  console.log('3. npm run dist (打包当前平台)');
  console.log('   或 npm run dist:win (Windows)');
  console.log('   或 npm run dist:mac (macOS)');
} else {
  console.log('❌ 配置检查失败，请修复上述问题后重试。');
}

console.log('\n📖 详细说明请查看 BUILD.md 文件');
