// 需求：参考 21 天学习法/间隔重复，学完后按 D+1 / D+3 / D+7 安排“温故知新”复习。
// 以下锁定复习调度、到期判定、达标推进与跨月日期等纯逻辑（日期注入，保证确定性）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './sandbox.mjs';

function passedS1(app, passedIso = '2026-09-01T10:00:00') {
  const { STATE, AppCore } = app.ctx;
  AppCore.recordStageQuiz(STATE, 's1', 1, 5, 5, {}, passedIso);
  return STATE;
}

test('首次通过测验即建立复习档案：第 0 层、待 D+1 复习；重复通过不重置档案', () => {
  const app = loadApp({}, '#/s1');
  const STATE = passedS1(app);
  const e = STATE.review.s1;
  assert.ok(e, '应建立 s1 复习档案');
  assert.equal(e.level, 0);
  assert.equal(e.passedAt, '2026-09-01T10:00:00');
  // 再次通过（例如重做拿满分）不得覆盖原始学习时间与复习记录
  app.ctx.AppCore.recordStageQuiz(STATE, 's1', 1, 5, 5, {}, '2026-09-20T10:00:00');
  assert.equal(STATE.review.s1.passedAt, '2026-09-01T10:00:00');
});

test('复习节点日期：学习当天不到期，D+1 当天到期', () => {
  const app = loadApp({}, '#/s1');
  passedS1(app);
  const C = app.ctx.AppCore, e = app.ctx.STATE.review.s1;
  let st = C.reviewStatus(e, '2026-09-01');
  assert.equal(st.due, false);
  assert.equal(st.dueNode, 1);
  assert.equal(st.nextDate, '2026-09-02');
  st = C.reviewStatus(e, '2026-09-02');
  assert.equal(st.due, true, '9/2 应提示复习第 1 轮');
  assert.equal(st.dueNode, 1);
});

test('未到复习日时复习不推进层级', () => {
  const app = loadApp({}, '#/s1');
  passedS1(app);
  const C = app.ctx.AppCore, e = app.ctx.STATE.review.s1;
  const r = C.applyReview(e, 100, true, '2026-09-01T12:00:00', '2026-09-01');
  assert.equal(r.advanced, false);
  assert.equal(e.level, 0);
});

test('D+1 到期且达标 → 升到第 1 层，下一节点为 D+3（9/4）', () => {
  const app = loadApp({}, '#/s1');
  passedS1(app);
  const C = app.ctx.AppCore, STATE = app.ctx.STATE;
  const r = C.applyReview(STATE.review.s1, 100, true, '2026-09-02T09:00:00', '2026-09-02');
  assert.equal(r.advanced, true);
  assert.equal(STATE.review.s1.level, 1);
  assert.equal(STATE.review.s1.log.length, 1);
  const st = C.reviewStatus(STATE.review.s1, '2026-09-02');
  assert.equal(st.dueNode, 3);
  assert.equal(st.nextDate, '2026-09-04');
});

test('到期但复习测试未达 80 分，不推进、仍可再试', () => {
  const app = loadApp({}, '#/s1');
  passedS1(app);
  const C = app.ctx.AppCore, e = app.ctx.STATE.review.s1;
  const r = C.applyReview(e, 60, false, '2026-09-02T09:00:00', '2026-09-02');
  assert.equal(r.advanced, false);
  assert.equal(e.level, 0);
  assert.equal(C.reviewStatus(e, '2026-09-02').due, true);
});

test('连续在 D+1 / D+3 / D+7 达标后进入长期记忆（第 3 层，done）', () => {
  const app = loadApp({}, '#/s1');
  passedS1(app);
  const C = app.ctx.AppCore, e = app.ctx.STATE.review.s1;
  C.applyReview(e, 100, true, '2026-09-02T09:00:00', '2026-09-02'); // L1
  let st = C.reviewStatus(e, '2026-09-04');
  assert.equal(st.dueNode, 3); assert.equal(st.due, true);
  C.applyReview(e, 100, true, '2026-09-04T09:00:00', '2026-09-04'); // L2
  st = C.reviewStatus(e, '2026-09-08');
  assert.equal(st.dueNode, 7); assert.equal(st.due, true);
  C.applyReview(e, 100, true, '2026-09-08T09:00:00', '2026-09-08'); // L3
  st = C.reviewStatus(e, '2026-09-08');
  assert.equal(st.done, true);
  assert.equal(st.due, false);
  assert.equal(e.level, 3);
});

test('复习日期跨月正确（8/31 学习：9/1、9/3、9/7）', () => {
  const app = loadApp({}, '#/s1');
  const C = app.ctx.AppCore, STATE = app.ctx.STATE;
  C.recordStageQuiz(STATE, 's1', 1, 5, 5, {}, '2026-08-31T10:00:00');
  const e = STATE.review.s1;
  assert.equal(C.reviewStatus(e, '2026-08-31').nextDate, '2026-09-01');
  C.applyReview(e, 100, true, '2026-09-01T09:00:00', '2026-09-01');
  assert.equal(C.reviewStatus(e, '2026-09-01').nextDate, '2026-09-03');
  C.applyReview(e, 100, true, '2026-09-03T09:00:00', '2026-09-03');
  assert.equal(C.reviewStatus(e, '2026-09-03').nextDate, '2026-09-07');
});

test('dueList 只列出“已通过且到期”的阶段，未通过/未到期/已稳固都不列', () => {
  const app = loadApp({}, '#/home');
  const C = app.ctx.AppCore, STATE = app.ctx.STATE;
  C.recordStageQuiz(STATE, 's1', 1, 5, 5, {}, '2026-09-01T10:00:00'); // 9/2 到期
  C.recordStageQuiz(STATE, 's2', 2, 5, 5, {}, '2026-09-02T10:00:00'); // 9/3 才到 D1
  const due = C.dueList(STATE, '2026-09-02').map(x => x.id);
  assert.equal(JSON.stringify(due), '["s1"]');
  assert.equal(C.dueList(STATE, '2026-09-01').length, 0, '9/1 两个阶段都未到期');
});

test('旧存档没有 review 字段也能安全加载，不报错', () => {
  const old = {
    'tennis-class-progress-v1': JSON.stringify({ unlocked: 2, quiz: { s1: { passed: true } }, hw: {} }),
  };
  const app = loadApp(old, '#/home');
  assert.equal(typeof app.ctx.STATE.review, 'object');
  assert.equal(Object.keys(app.ctx.STATE.review).length, 0);
});

test('阶段页渲染“主动回忆”清单与 D+1/D+3/D+7 复习节点', () => {
  const app = loadApp({}, '#/s1');
  const { STATE, AppCore, renderReview, STAGES } = app.ctx;
  AppCore.recordStageQuiz(STATE, 's1', 1, 5, 5, {}, '2026-09-01T10:00:00');
  renderReview(STAGES[0]);
  const html = app.ctx.document.querySelector('#reviewMount').innerHTML;
  assert.ok(html.includes('主动回忆'), '应渲染主动回忆板块');
  assert.ok(html.includes('问题 1'), '应渲染回忆问题条目');
  for (const n of ['D+1', 'D+3', 'D+7']) assert.ok(html.includes(n), '应包含节点 ' + n);
});

test('未通过测验时，复习区显示“通过后开启计划”的引导而非测试按钮', () => {
  const app = loadApp({}, '#/s1'); // 初始进入 s1 即已渲染 renderReview
  const html = app.ctx.document.querySelector('#reviewMount').innerHTML;
  assert.ok(html.includes('主动回忆'));
  assert.ok(html.includes('通过本阶段测验后'));
  assert.equal(html.includes('rvStart'), false, '未通过不应出现开始复习按钮');
});

test('首页在有到期复习时渲染“今日温故”面板', () => {
  const app = loadApp({}, '#/home');
  const { STATE, AppCore, renderHome } = app.ctx;
  AppCore.recordStageQuiz(STATE, 's1', 1, 5, 5, {}, '2026-09-01T10:00:00');
  // 让“今天”为到期日：直接把 today 固定为 2026-09-02 不可行（renderHome 内部取系统日），
  // 故改为把学习日设成足够早（10 天前），使 D+1/D+3/D+7 全部到期
  STATE.review.s1.passedAt = '2026-08-20T10:00:00';
  renderHome();
  const html = app.ctx.document.querySelector('#app').innerHTML;
  assert.ok(html.includes('今日温故'));
});
