/**
 * node_modules 瘦身脚本
 * 
 * 在 Electron 打包前运行，清理 node_modules 中不必要的文件：
 * - 类型定义文件（@types/*）
 * - 文档、变更日志、许可证等
 * - 源码映射文件
 * - 测试文件
 * - 不必要的二进制文件
 * 
 * 使用方式: node script/clean-node-modules.js
 */

const fs = require('fs');
const path = require('path');

const serverDir = path.join(__dirname, '../server');
const nodeModulesDir = path.join(serverDir, 'node_modules');

// 需要删除的文件/目录模式
const patterns = [
  // 类型定义 - 运行时不需要
  { type: 'dir', pattern: /^@types$/ },
  
  // 文档文件
  { type: 'file', pattern: /^CHANGELOG/i },
  { type: 'file', pattern: /^CHANGE_LOG/i },
  { type: 'file', pattern: /^HISTORY/i },
  { type: 'file', pattern: /^README/i },
  { type: 'file', pattern: /^readme/i },
  { type: 'file', pattern: /^LICENSE/i },
  { type: 'file', pattern: /^LICENCE/i },
  { type: 'file', pattern: /^CONTRIBUTING/i },
  { type: 'file', pattern: /^AUTHORS/i },
  { type: 'file', pattern: /^CHANGES/i },
  { type: 'file', pattern: /^UPGRADING/i },
  { type: 'file', pattern: /^TODO/i },
  { type: 'file', pattern: /^\.github/i },
  { type: 'file', pattern: /^\.git/i },
  { type: 'file', pattern: /^\.gitkeep/i },
  { type: 'file', pattern: /^\.npmignore/i },
  { type: 'file', pattern: /^\.editorconfig/i },
  { type: 'file', pattern: /^\.travis/i },
  { type: 'file', pattern: /^appveyor/i },
  { type: 'file', pattern: /^\.coveralls/i },
  { type: 'file', pattern: /^\.nyc_output/i },
  { type: 'file', pattern: /^\.eslint/i },
  { type: 'file', pattern: /^\.prettier/i },
  { type: 'file', pattern: /^\.jshint/i },
  { type: 'file', pattern: /^\.jscs/i },
  { type: 'file', pattern: /^tslint/i },
  { type: 'file', pattern: /^stylelint/i },
  { type: 'file', pattern: /^commitlint/i },
  { type: 'file', pattern: /^husky/i },
  { type: 'file', pattern: /^lint-staged/i },
  
  // 源码映射
  { type: 'file', pattern: /\.map$/ },
  
  // TypeScript 源码（非 node_modules 嵌套）
  { type: 'file', pattern: /\.ts$/ },
  { type: 'file', pattern: /\.tsx$/ },
  
  // Markdown 文档
  { type: 'file', pattern: /\.md$/ },
  { type: 'file', pattern: /\.markdown$/ },
  { type: 'file', pattern: /\.mdown$/ },
  
  // 测试文件
  { type: 'file', pattern: /\.test\./ },
  { type: 'file', pattern: /\.spec\./ },
  { type: 'file', pattern: /^test$/i },
  { type: 'file', pattern: /^tests$/i },
  { type: 'file', pattern: /^__tests__$/i },
  { type: 'file', pattern: /^__test__$/i },
  { type: 'file', pattern: /^testing$/i },
  { type: 'file', pattern: /^benchmark/i },
  { type: 'file', pattern: /^benchmarks/i },
  { type: 'file', pattern: /^perf/i },
  { type: 'file', pattern: /^fixtures/i },
  { type: 'file', pattern: /^examples/i },
  { type: 'file', pattern: /^example$/i },
  { type: 'file', pattern: /^demo$/i },
  { type: 'file', pattern: /^demos$/i },
  
  // 构建相关
  { type: 'file', pattern: /^Makefile/i },
  { type: 'file', pattern: /^Gulpfile/i },
  { type: 'file', pattern: /^gulpfile/i },
  { type: 'file', pattern: /^Gruntfile/i },
  { type: 'file', pattern: /^rollup/i },
  { type: 'file', pattern: /^webpack/i },
  { type: 'file', pattern: /^babel/i },
  { type: 'file', pattern: /^tsconfig/i },
  { type: 'file', pattern: /^jest/i },
  { type: 'file', pattern: /^karma/i },
  { type: 'file', pattern: /^mocha/i },
  { type: 'file', pattern: /^nyc/i },
  { type: 'file', pattern: /^\.babel/i },
  { type: 'file', pattern: /^\.nyc/i },
  
  // 源码目录（部分包会包含 src）
  { type: 'dir', pattern: /^src$/ },
  
  // 图片等资源
  { type: 'file', pattern: /\.png$/i },
  { type: 'file', pattern: /\.jpg$/i },
  { type: 'file', pattern: /\.jpeg$/i },
  { type: 'file', pattern: /\.gif$/i },
  { type: 'file', pattern: /\.ico$/i },
  { type: 'file', pattern: /\.svg$/i },
  { type: 'file', pattern: /\.tiff$/i },
  { type: 'file', pattern: /\.webp$/i },
  
  // 字体文件
  { type: 'file', pattern: /\.woff$/i },
  { type: 'file', pattern: /\.woff2$/i },
  { type: 'file', pattern: /\.ttf$/i },
  { type: 'file', pattern: /\.eot$/i },
  
  // 其他
  { type: 'file', pattern: /\.yaml$/i },
  { type: 'file', pattern: /\.yml$/i },
  { type: 'file', pattern: /\.txt$/i },
  { type: 'file', pattern: /\.log$/i },
];

// 统计信息
let stats = {
  deletedFiles: 0,
  deletedDirs: 0,
  savedBytes: 0,
};

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function shouldDelete(name, type) {
  return patterns.some(p => p.type === type && p.pattern.test(name));
}

function getSize(itemPath) {
  try {
    const stat = fs.statSync(itemPath);
    if (stat.isDirectory()) {
      let total = 0;
      const items = fs.readdirSync(itemPath);
      for (const item of items) {
        total += getSize(path.join(itemPath, item));
      }
      return total;
    }
    return stat.size;
  } catch {
    return 0;
  }
}

function cleanNodeModules(dir) {
  if (!fs.existsSync(dir)) return;
  
  try {
    const items = fs.readdirSync(dir);
    
    for (const item of items) {
      const itemPath = path.join(dir, item);
      
      // 跳过 node_modules 自身的嵌套（保留其他包的 node_modules）
      if (item === 'node_modules') {
        cleanNodeModules(itemPath);
        continue;
      }
      
      // ⚠️ 保护规则：跳过 typescript/lib/ 目录
      // TypeScript 编译器需要 lib.*.d.ts 标准库文件才能正常工作
      const relativePath = path.relative(nodeModulesDir, itemPath);
      if (relativePath.startsWith('typescript' + path.sep + 'lib')) {
        continue;
      }
      
      try {
        const stat = fs.statSync(itemPath);
        const isDir = stat.isDirectory();
        
        if (shouldDelete(item, isDir ? 'dir' : 'file')) {
          const size = getSize(itemPath);
          
          if (isDir) {
            fs.rmSync(itemPath, { recursive: true, force: true });
            stats.deletedDirs++;
          } else {
            fs.unlinkSync(itemPath);
            stats.deletedFiles++;
          }
          
          stats.savedBytes += size;
          console.log(`  🗑️  Deleted: ${path.relative(nodeModulesDir, itemPath)} (${formatBytes(size)})`);
        } else if (isDir) {
          // 递归清理子目录
          cleanNodeModules(itemPath);
        }
      } catch (err) {
        // 跳过权限错误等
      }
    }
  } catch (err) {
    console.error(`Error reading directory ${dir}:`, err.message);
  }
}


console.log('🔍 Starting node_modules cleanup...');
console.log(`📁 Target: ${nodeModulesDir}\n`);

if (!fs.existsSync(nodeModulesDir)) {
  console.error('❌ node_modules not found at:', nodeModulesDir);
  process.exit(1);
}

// 先获取原始大小
const originalSize = getSize(nodeModulesDir);
console.log(`📊 Original size: ${formatBytes(originalSize)}\n`);

// 执行清理
cleanNodeModules(nodeModulesDir);

// 计算节省的空间
console.log(`\n✅ Cleanup complete!`);
console.log(`   Deleted files: ${stats.deletedFiles}`);
console.log(`   Deleted directories: ${stats.deletedDirs}`);
console.log(`   Space saved: ${formatBytes(stats.savedBytes)}`);
console.log(`   Original size: ${formatBytes(originalSize)}`);
console.log(`   Estimated new size: ${formatBytes(Math.max(0, originalSize - stats.savedBytes))}`);
