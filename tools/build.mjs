// 构建脚本：把 source/index.html 中引用的本地图片内嵌为 data URI，
// 输出仓库根的单文件 index.html（GitHub Pages 直接服务）。
// 无第三方依赖：node tools/build.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const srcHtml = join(repo, 'source', 'index.html');
let html = readFileSync(srcHtml, 'utf-8');

const refs = [...html.matchAll(/assets\/([\w.-]+)/g)].map(m => m[1]);
const uniq = [...new Set(refs)];
for (const name of uniq) {
  const p = join(repo, 'source', 'assets', name);
  if (!existsSync(p)) throw new Error('missing asset: ' + p);
  const b64 = readFileSync(p).toString('base64');
  const mime = name.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const uri = `data:${mime};base64,${b64}`;
  html = html.split('assets/' + name).join(uri);
}

if (html.includes('assets/')) {
  throw new Error('仍有未内嵌的 assets/ 引用');
}
const out = join(repo, 'index.html');
writeFileSync(out, html, 'utf-8');
console.log('built index.html, embedded:', uniq.join(', '), '| KB:', Math.round(Buffer.byteLength(html) / 1024));
