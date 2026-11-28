// 裁判模式：10 场 42 题的数据完整性、全对流程、错题记录与迁移
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './sandbox.mjs';

function correctRun(app) {
  const ctx = app.ctx;
  for (let mi = 0; mi < ctx.REF_MATCH_COUNT; mi++) {
    const m = ctx.REF_MATCHES[mi];
    for (let qi = 0; qi < m.questions.length; qi++) {
      const q = m.questions[qi];
      const r = ctx.AppCore.refRecordAnswer(ctx.STATE, mi, q.a);
      assert.equal(r.ok, true);
      assert.equal(r.correct, true);
      ctx.AppCore.refAdvance(ctx.STATE, mi);
    }
    assert.equal(ctx.STATE.referee.matches[mi].done, true, `第 ${mi + 1} 场应完成`);
  }
  ctx.saveState();
}

test('裁判模式数据：10 场、42 题、选项与答案合法', () => {
  const app = loadApp({}, '#/home');
  const ctx = app.ctx;
  assert.equal(ctx.REF_MATCH_COUNT, 10);
  assert.equal(ctx.REF_MATCHES.length, 10);
  assert.equal(ctx.REF_TOTAL_Q, 42);
  for (const m of ctx.REF_MATCHES) {
    assert.ok(m.questions.length >= 3, `${m.title} 题量`);
    for (const q of m.questions) {
      assert.ok(q.opts.length >= 2, `${m.title} 选项`);
      assert.ok(q.a >= 0 && q.a < q.opts.length, `${m.title} 答案下标`);
      assert.equal(typeof q.why, 'string');
      assert.ok(q.why.length > 10);
    }
  }
});

test('全对跑完 10 场：42/42、每场完成、进度可持久化', () => {
  const day1 = loadApp({}, '#/home');
  correctRun(day1);
  const total = day1.ctx.STATE.referee.matches.reduce((n, s) => n + s.correct, 0);
  assert.equal(total, 42);
  const done = day1.ctx.STATE.referee.matches.filter(s => s.done).length;
  assert.equal(done, 10);

  const day2 = loadApp(day1.storage._mem, '#/home');
  assert.equal(day2.ctx.STATE.referee.matches.filter(s => s.done).length, 10);
  assert.equal(day2.ctx.STATE.referee.matches.reduce((n, s) => n + s.correct, 0), 42);
});

test('答错会记录错题，且不增加本场得分', () => {
  const app = loadApp({}, '#/home');
  const ctx = app.ctx;
  const q = ctx.REF_MATCHES[0].questions[0];
  const wrong = (q.a + 1) % q.opts.length;
  const r = ctx.AppCore.refRecordAnswer(ctx.STATE, 0, wrong);
  assert.equal(r.ok, true);
  assert.equal(r.correct, false);
  assert.equal(ctx.STATE.referee.matches[0].correct, 0);
  assert.equal(ctx.STATE.referee.matches[0].wrong.length, 1);
  assert.equal(ctx.STATE.referee.matches[0].wrong[0].answer, q.a);
});

test('旧存档没有 referee 字段时安全补默认值', () => {
  const old = {
    'tennis-class-progress-v1': JSON.stringify({ unlocked: 2, quiz: {}, hw: {}, review: {}, finalBest: null, finalPassed: false, lastView: '#/home' }),
  };
  const app = loadApp(old, '#/home');
  assert.equal(app.ctx.STATE.referee.matches.length, 10);
  assert.equal(app.ctx.STATE.referee.matches[0].done, false);
});

test('答题后刷新：当前题保持锁定，不会重复加分', () => {
  const a = loadApp({}, '#/home');
  const q = a.ctx.REF_MATCHES[0].questions[0];
  const r1 = a.ctx.AppCore.refRecordAnswer(a.ctx.STATE, 0, q.a);
  assert.equal(r1.ok, true);
  a.ctx.saveState();

  const b = loadApp(a.storage._mem, '#/home');
  const st = b.ctx.STATE.referee.matches[0];
  assert.equal(st.locked, true);
  assert.equal(st.picked, q.a);
  assert.equal(st.correct, 1);
  const r2 = b.ctx.AppCore.refRecordAnswer(b.ctx.STATE, 0, q.a);
  assert.equal(r2.ok, false, '锁定后不能再次提交');
  assert.equal(st.correct, 1, '得分没有重复增加');
});

test('进度码导出/导入包含裁判模式进度', () => {
  const a = loadApp({}, '#/home');
  correctRun(a);
  const code = a.ctx.AppCore.exportProgress(a.ctx.STATE);
  const b = loadApp({}, '#/home');
  const r = b.ctx.AppCore.importProgress(code, b.ctx.STATE);
  assert.equal(r.ok, true);
  assert.equal(b.ctx.STATE.referee.matches.filter(s => s.done).length, 10);
  assert.equal(b.ctx.STATE.referee.matches.reduce((n, s) => n + s.correct, 0), 42);
});
