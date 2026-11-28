/* eslint-disable no-undef */
import fs from 'fs';
import path from 'path';
import child_process from 'child_process';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import chalk from 'chalk';
import { listStaticProjects } from './list-static-projects.mjs';
const __dirname = dirname(fileURLToPath(import.meta.url));

// 移动端产物目录（Capacitor webDir，见 mobile-app/capacitor.config.ts）
const WWW_DIR = path.resolve(__dirname, '../../mobile-app/www');
const LIB_SRC = path.resolve(__dirname, '../../enterprise-chat/server/public/lib');

// index.mobile.html 只引用这 7 个 lib 目录。
// 实测 enterprise-chat/server/public/lib 共 305M，其中 office 87M、
// file-viewer 193M —— 移动端用不到，必须排除，否则安装包白增 280M。
const LIB_DIRS = [
  'react@18.2.0',
  'react-dom@18.2.0',
  'echarts',
  'pdfjs',
  'xlsx',
  'lucide',
  'katex',
];

function getProjects() {
  return listStaticProjects(path.resolve(__dirname, '../static'));
}

function buildProject(name) {
  return new Promise((resolve, reject) => {
    console.log(chalk.blue(`build ${name} (mobile) start`));
    const childProcess = child_process.exec(
      `webpack --config webpack.mobile.config.js --name ${name}`,
      { cwd: path.resolve(__dirname, '..'), maxBuffer: 64 * 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          reject(err);
          return;
        }
        console.log(chalk.green(`build ${name} (mobile) complete`));
        resolve();
      }
    );
    childProcess.stdout.pipe(process.stdout);
    childProcess.stderr.pipe(process.stderr);
  });
}

// webpack output.clean 会清空 www，所以 lib 必须在 webpack 结束后再拷。
function copyLibs() {
  for (const dir of LIB_DIRS) {
    const from = path.join(LIB_SRC, dir);
    const to = path.join(WWW_DIR, 'lib', dir);
    if (!fs.existsSync(from)) {
      console.log(chalk.yellow(`skip lib: ${dir} (源不存在)`));
      continue;
    }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.cpSync(from, to, { recursive: true });
  }
}

// 自检：变体链写反不会报错，只会静默退回 enter 行为，所以扫一遍产物。
function verify() {
  const indexHtml = path.join(WWW_DIR, 'index.html');
  if (!fs.existsSync(indexHtml)) {
    throw new Error(`产物缺失：${indexHtml}`);
  }
  const html = fs.readFileSync(indexHtml, 'utf8');
  if (html.includes('cdn.sally.bot')) {
    throw new Error('index.html 仍残留 CDN 地址，移动端必须全部本地化');
  }
  let bundle = '';
  for (const f of fs.readdirSync(WWW_DIR)) {
    if (f.endsWith('.js')) {
      bundle += fs.readFileSync(path.join(WWW_DIR, f), 'utf8');
    }
  }
  if (!bundle.includes('mobile-active-profile')) {
    console.log(
      chalk.red(
        '警告：产物里找不到 mobile-active-profile，site.mobile / server-profiles 可能未被 .mobile 变体命中'
      )
    );
  }
}

async function main() {
  const projects = getProjects();
  console.log(chalk.red('build start (mobile)'));

  for (const project of projects) {
    await buildProject(project);
  }

  copyLibs();
  verify();
  fs.writeFileSync(path.join(WWW_DIR, '.gitkeep'), '');
  console.log(chalk.red(`build end (mobile) -> ${WWW_DIR}`));
}

main().catch((err) => {
  console.error(chalk.red(err && err.message ? err.message : err));
  process.exit(1);
});
