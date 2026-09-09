// 测试沙箱：提取 source/index.html 内联 <script>，在 Node vm 中运行，
// 提供内存版 localStorage 与最小 DOM，使页面逻辑无需浏览器即可被真实执行与断言。
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const sourceHtml = join(here, '..', 'source', 'index.html');

export function makeEl(id) {
  const listeners = {};
  return {
    id,
    innerHTML: '',
    textContent: '',
    style: {},
    dataset: {},
    offsetTop: 120,
    classList: {
      _set: new Set(),
      add(...c) { c.forEach(x => this._set.add(x)); },
      remove(...c) { c.forEach(x => this._set.delete(x)); },
      contains(c) { return this._set.has(c); },
      toggle(c) { this._set.has(c) ? this._set.delete(c) : this._set.add(c); },
    },
    getAttribute(k) { return this['_attr_' + k] ?? null; },
    setAttribute(k, v) { this['_attr_' + k] = String(v); },
    querySelector() { return makeEl('child'); },
    querySelectorAll() { return []; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    removeEventListener() {},
    appendChild() {},
    _listeners: listeners,
  };
}

export function loadApp(seedStorage = {}, initialHash = '#/home') {
  const html = readFileSync(sourceHtml, 'utf-8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('未找到内联脚本');
  const code = m[1];

  // 内存 localStorage
  const mem = Object.create(null);
  for (const k of Object.keys(seedStorage)) mem[k] = seedStorage[k];
  const localStorage = {
    getItem: k => (k in mem ? mem[k] : null),
    setItem(k, v) { mem[k] = String(v); },
    removeItem(k) { delete mem[k]; },
    clear() { for (const k in mem) delete mem[k]; },
    _mem: mem,
  };

  const els = new Map();
  const document = {
    querySelector(sel) {
      if (!els.has(sel)) els.set(sel, makeEl(sel));
      return els.get(sel);
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    documentElement: { scrollTop: 0 },
    body: { scrollTop: 0 },
  };

  const winListeners = {};
  const scrollCalls = [];
  const timers = [];
  const queueTimer = fn => { timers.push(fn); return timers.length; };
  const location = { hash: initialHash };
  const window = {
    location,
    localStorage,
    document,
    addEventListener(ev, fn) { (winListeners[ev] = winListeners[ev] || []).push(fn); },
    removeEventListener() {},
    scrollTo(...args) {
      scrollCalls.push(args);
      if (typeof args[0] === 'number') document.documentElement.scrollTop = args[1] ?? 0;
    },
    requestAnimationFrame: queueTimer,
    setTimeout: queueTimer,
    clearTimeout() {},
    innerWidth: 390,
    history: { scrollRestoration: 'auto' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  window.window = window;
  window.globalThis = window;

  const alerts = [];
  const sandbox = {
    window, document, location, localStorage,
    navigator: { userAgent: 'node-test' },
    alert: m => alerts.push(m),
    console,
    Math, JSON, Date, Object, Array, String, Number, Boolean, RegExp, isNaN, parseInt, parseFloat,
    setTimeout: queueTimer, clearTimeout: () => {}, requestAnimationFrame: queueTimer,
  };
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInNewContext(code, sandbox, { filename: 'tennis-app.js' });

  return {
    ctx: sandbox,
    storage: localStorage,
    alerts,
    scrollCalls,
    flushTimers() { const pending = timers.splice(0); pending.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); },
    hashchange() { (winListeners.hashchange || []).forEach(fn => fn()); },
    goto(hash) { location.hash = hash; this.hashchange(); },
  };
}
