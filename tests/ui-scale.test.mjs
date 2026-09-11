// 需求：整体字体/排版放大到 130%。用统一缩放令牌实现，测试锁定系数与挂载点，防止被误改。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'source', 'index.html'), 'utf-8');

test('存在统一缩放令牌 --ui-scale，且取值恰好为 1.3（130%）', () => {
  const m = html.match(/--ui-scale\s*:\s*([0-9.]+)\s*;/);
  assert.ok(m, '必须在 :root 定义 --ui-scale');
  assert.equal(parseFloat(m[1]), 1.3);
});

test('缩放通过根元素 html 的 zoom 生效（等比放大字号与排版，而非只改个别字号）', () => {
  assert.match(html, /html\s*\{[^}]*zoom\s*:\s*var\(--ui-scale\)/s, 'html 规则应使用 zoom: var(--ui-scale)');
});

test('基础正文字号仍保留为基准 16px（缩放交给 zoom，避免双重放大）', () => {
  assert.match(html, /body\s*\{[^}]*font-size\s*:\s*16px/s);
});
