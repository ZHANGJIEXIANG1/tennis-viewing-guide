// 问题 2：切换到下一阶段后，视图必须回到页面顶部，而不是停在上一阶段的底部
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './sandbox.mjs';

function scrollDown(app, y) {
  app.ctx.document.documentElement.scrollTop = y;
  app.ctx.document.body.scrollTop = y;
}

test('关闭浏览器历史滚动恢复，避免移动端把新页面“恢复”到底部', () => {
  const app = loadApp({}, '#/home');
  assert.equal(app.ctx.window.history.scrollRestoration, 'manual');
});

test('goTop 立即把 window 与所有滚动容器归零', () => {
  const app = loadApp({}, '#/s1');
  app.flushTimers();
  assert.equal(typeof app.ctx.AppCore.goTop, 'function', '应抽出统一的回顶函数');
  scrollDown(app, 900);
  app.ctx.AppCore.goTop();
  assert.equal(app.ctx.document.documentElement.scrollTop, 0);
  assert.equal(app.ctx.document.body.scrollTop, 0);
  const last = app.scrollCalls[app.scrollCalls.length - 1];
  assert.equal(last[0], 0);
  assert.equal(last[1], 0);
});

test('goTop 在下一帧/下一拍再次回顶，纠正移动端异步滚动恢复', () => {
  const app = loadApp({}, '#/s1');
  app.flushTimers();
  app.ctx.AppCore.goTop();
  const before = app.scrollCalls.length;
  // 模拟浏览器在当前任务结束后又把位置“恢复”到底部
  scrollDown(app, 900);
  app.flushTimers(); // 执行延迟补偿
  assert.ok(app.scrollCalls.length > before, '延迟补偿应再次调用 scrollTo');
  assert.equal(app.ctx.document.documentElement.scrollTop, 0, '补偿后仍在顶部');
});

test('【用户场景回归】在 s1 底部点“下一阶段”进入 s2，页面停在顶部', () => {
  const app = loadApp({}, '#/s1');
  // 学完 s1 并通过测验，解锁 s2（与真实操作路径一致）
  app.ctx.AppCore.recordStageQuiz(app.ctx.STATE, 's1', 1, 5, 5);
  app.flushTimers();
  scrollDown(app, 1200); // 用户在第一阶段底部
  const n0 = app.scrollCalls.length;
  app.goto('#/s2');       // 点击“下一阶段”
  assert.equal(app.ctx.location.hash, '#/s2');
  assert.equal(app.ctx.document.documentElement.scrollTop, 0, '进入 s2 后应立即回顶');
  // 浏览器异步滚动恢复把位置拉回底部，延迟补偿必须纠正
  scrollDown(app, 1200);
  app.flushTimers();
  assert.equal(app.ctx.document.documentElement.scrollTop, 0);
  assert.ok(app.scrollCalls.length > n0);
});

test('返回学习地图、进入结业考同样回到顶部', () => {
  const app = loadApp({}, '#/s3');
  app.flushTimers();
  scrollDown(app, 800);
  app.goto('#/home');
  assert.equal(app.ctx.document.documentElement.scrollTop, 0);
  scrollDown(app, 800);
  app.goto('#/final');
  assert.equal(app.ctx.document.documentElement.scrollTop, 0);
});
