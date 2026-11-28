// 构建脚本：把 source/index.html 输出到仓库根，供 GitHub Pages 直接服务。
// 图片走仓库根 assets/ 目录（而不是 base64 内嵌），避免 1MB 内联脚本拖慢首屏。
// 无第三方依赖：node tools/build.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const srcHtml = join(repo, 'source', 'index.html');
let html = readFileSync(srcHtml, 'utf-8');

const refs = [...html.matchAll(/assets\/([\w.-]+)/g)].map(m => m[1]);
const uniq = [...new Set(refs)];
const outAssets = join(repo, 'assets');
mkdirSync(outAssets, { recursive: true });
for (const name of uniq) {
  const p = join(repo, 'source', 'assets', name);
  if (!existsSync(p)) throw new Error('missing asset: ' + p);
  copyFileSync(p, join(outAssets, name));
}

const out = join(repo, 'index.html');
writeFileSync(out, html, 'utf-8');
console.log('built index.html, copied assets:', uniq.join(', '), '| KB:', Math.round(Buffer.byteLength(html) / 1024));
