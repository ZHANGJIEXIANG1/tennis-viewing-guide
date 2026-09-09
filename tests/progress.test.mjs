// 问题 1：学习进度必须跨会话记忆（含解锁、测验、作业、上次位置、容灾与迁移）
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './sandbox.mjs';

test('首次访问是干净的初始状态：仅解锁第 1 阶段', () => {
  const app = loadApp({}, '#/home');
  assert.equal(app.ctx.STATE.unlocked, 1);
  assert.equal(Object.keys(app.ctx.STATE.quiz).length, 0);
  assert.equal(Object.keys(app.ctx.STATE.hw).length, 0);
});

test('阶段测验过关后解锁下一阶段，并被持久化', () => {
  const app = loadApp({}, '#/s1');
  const S = app.ctx.STATE, Core = app.ctx.AppCore;
  assert.equal(typeof Core.recordStageQuiz, 'function', '过关逻辑应抽为可测函数 AppCore.recordStageQuiz');
  // s1 共 5 题，答对 5 题
  const r = Core.recordStageQuiz(S, 's1', 1, 5, 5);
  assert.equal(r.passed, true);
  assert.equal(S.quiz.s1.passed, true);
  assert.equal(S.unlocked, 2, '过关后应解锁第 2 阶段');
  app.ctx.saveState();
  assert.ok(app.storage.getItem('tennis-class-progress-v1'), '主存档已写入');
});

test('【核心回归】第二天重新打开网站，进度仍在、不会从头开始', () => {
  const day1 = loadApp({}, '#/s1');
  day1.ctx.AppCore.recordStageQuiz(day1.ctx.STATE, 's1', 1, 5, 5);
  day1.ctx.saveState();
  // 勾选一项作业并保存
  day1.ctx.STATE.hw.s1 = [true, false, false];
  day1.ctx.saveState();

  // 用同一份本地存储启动“第二天”的新会话
  const day2 = loadApp(day1.storage._mem, '#/home');
  assert.equal(day2.ctx.STATE.unlocked, 2, '仍解锁到第 2 阶段');
  assert.equal(day2.ctx.STATE.quiz.s1.passed, true, 's1 测验通过状态被记住');
  assert.equal(JSON.stringify(day2.ctx.STATE.hw.s1), '[true,false,false]', '作业勾选被记住');
});

test('未达 80 分不过关、不解锁下一阶段', () => {
  const app = loadApp({}, '#/s1');
  const r = app.ctx.AppCore.recordStageQuiz(app.ctx.STATE, 's1', 1, 3, 5);
  assert.equal(r.passed, false);
  assert.equal(app.ctx.STATE.unlocked, 1);
});

test('主存档损坏时，回退备份存档，不丢进度、不报错', () => {
  const day1 = loadApp({}, '#/s1');
  day1.ctx.AppCore.recordStageQuiz(day1.ctx.STATE, 's1', 1, 5, 5);
  day1.ctx.saveState();
  const mem = day1.storage._mem;
  mem['tennis-class-progress-v1'] = '{broken json,,,,'; // 主存档损坏
  const day2 = loadApp(mem, '#/home');
  assert.equal(day2.ctx.STATE.unlocked, 2, '从备份恢复了解锁状态');
  assert.equal(day2.ctx.STATE.quiz.s1.passed, true);
});

test('记住上次学习位置：重新打开时自动回到离开的阶段', () => {
  const day1 = loadApp({}, '#/home');
  day1.ctx.AppCore.recordStageQuiz(day1.ctx.STATE, 's1', 1, 5, 5);
  day1.ctx.saveState();
  day1.goto('#/s2'); // 学到第 2 阶段后离开
  assert.equal(day1.ctx.STATE.lastView, '#/s2');
  day1.ctx.saveState();

  const day2 = loadApp(day1.storage._mem, ''); // 重开时 URL 不带 hash
  assert.equal(day2.ctx.location.hash, '#/s2', '应自动回到上次的 s2');
});

test('进度码导出/导入可在不同设备间迁移进度', () => {
  const a = loadApp({}, '#/s1');
  a.ctx.AppCore.recordStageQuiz(a.ctx.STATE, 's1', 1, 5, 5);
  const code = a.ctx.AppCore.exportProgress(a.ctx.STATE);
  assert.equal(typeof code, 'string');
  assert.ok(code.length > 10);

  const b = loadApp({}, '#/home'); // 另一台设备，全新存储
  const r = b.ctx.AppCore.importProgress(code, b.ctx.STATE);
  assert.equal(r.ok, true);
  assert.equal(b.ctx.STATE.unlocked, 2);
  assert.equal(b.ctx.STATE.quiz.s1.passed, true);
});

test('导入非法进度码应安全失败而不是抛异常或污染状态', () => {
  const app = loadApp({}, '#/home');
  const r = app.ctx.AppCore.importProgress('not-a-valid-code!!!', app.ctx.STATE);
  assert.equal(r.ok, false);
  assert.equal(app.ctx.STATE.unlocked, 1);
});
