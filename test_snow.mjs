// 無頭測試：積雪 → 滾雪球 → 疊成雪人 → 移動雪人 → 種樹、裝飾 → 跨年時區與煙火。執行：node test_snow.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';

const handlers = {}, ctx2d = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
const canvas = { getContext: () => ctx2d, addEventListener: (n, f) => (handlers[n] = f), setPointerCapture() {} };
let rafCb;
const hud = { classList: { toggle() {} }, innerHTML: '' };
const sb = {
  document: {
    getElementById: (id) => (id === 'c' ? canvas : id === 'ny-hud' ? hud : {}),
    querySelectorAll: () => [],
    body: { classList: { toggle() {} }, dataset: {} },
  },
  innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  performance: { now: () => 0 }, requestAnimationFrame: (f) => (rafCb = f),
  addEventListener: (n, f) => { const prev = handlers['win_' + n]; handlers['win_' + n] = (e) => { prev?.(e); f(e); }; },
  navigator: { userAgent: 'Mac' }, Math, Float32Array, Object, Date, Intl,
};
sb.window = sb;
vm.createContext(sb);
vm.runInContext(readFileSync('src/keys.js', 'utf8') + readFileSync('src/snow.js', 'utf8') +
  `;globalThis.S={
    get ground(){return ground}, get balls(){return balls}, get trees(){return trees},
    get tool(){return tool}, get santa(){return santa}, get sparks(){return sparks},
    get rockets(){return rockets}, get fwParticles(){return fwParticles}, get nyState(){return nyState},
    setTool, applyKeys, applySettings, spawnSanta, getNewYearState, startNewYearPreview, launchFirework
  }`, sb);

let t = 0;
for (let i = 0; i < 60 * 60; i++) rafCb((t += 16.7)); // 模擬 1 分鐘
const avg = sb.S.ground.reduce((a, b) => a + b) / sb.S.ground.length;
console.log('平均積雪高度(px):', avg.toFixed(1));
assert(avg > 5, 'snow should pile up');

handlers.win_keydown({ key: 'b' }); // 進入堆雪人模式
const ballAt = (x0, x1) => { // 沿著雪地從 x0 滾到 x1
  handlers.pointerdown({ clientX: x0, clientY: 590, pointerId: 1 });
  for (let x = x0; x <= x1; x += 4) handlers.pointermove({ clientX: x, clientY: 599, movementX: 4, movementY: 0 });
  handlers.pointerup();
  for (let i = 0; i < 120; i++) rafCb((t += 16.7));
};
ballAt(100, 700);
const base = sb.S.balls[0];
console.log('底部雪球半徑:', base.r.toFixed(1), '落地:', !base.falling);
assert(base.r > 20 && !base.falling);

handlers.pointerdown({ clientX: 705, clientY: 50, pointerId: 1 }); // 在空中放一顆小球，讓它掉到大球上
handlers.pointerup();
for (let i = 0; i < 120; i++) rafCb((t += 16.7));
const head = sb.S.balls[1];
assert.equal(head.on, base, 'head should stack on base');
assert.equal(head.x, base.x, 'head should snap to center');
console.log('疊成雪人 ✔');

// 移動：抓住底部大球，整個雪人一起搬到 x=200，放開後頭還疊在身上
const tick = (n) => { for (let i = 0; i < n; i++) rafCb((t += 16.7)); };
sb.S.setTool('move');
handlers.pointerdown({ clientX: base.x, clientY: base.y, pointerId: 1 });
handlers.pointermove({ clientX: 200, clientY: base.y - 100 });
handlers.pointerup();
tick(120);
assert(Math.abs(base.x - 200) < 1 && !base.falling, 'base moved and landed');
assert.equal(head.on, base, 'head still on base after move');
assert.equal(head.x, base.x);
console.log('移動雪人 ✔');

// 種樹 + 裝飾：掛一顆彩球、放星星
sb.S.setTool('tree');
handlers.pointerdown({ clientX: 500, clientY: 300, pointerId: 1 }); handlers.pointerup();
tick(90);
const tree = sb.S.trees[0];
assert(tree && tree.grow === 1 && Math.abs(tree.y - (600 - sb.S.ground[125])) < 1, 'tree planted on snow');
sb.S.setTool('decorate');
handlers.pointerdown({ clientX: 500, clientY: tree.y - tree.h * 0.4, pointerId: 1 }); handlers.pointerup();
handlers.pointerdown({ clientX: 500, clientY: tree.y - tree.h, pointerId: 1 }); handlers.pointerup();
handlers.pointerdown({ clientX: 700, clientY: 100, pointerId: 1 }); handlers.pointerup(); // 點空白不會掛
assert.equal(tree.orns.length, 1); assert(tree.star);
console.log('種樹、裝飾 ✔');

// 自訂快捷鍵：工具鍵改成 Q，數字鍵就不再切換
sb.S.applyKeys({ move: 'Q' });
handlers.win_keydown({ key: 'q', code: 'KeyQ' });
assert.equal(sb.S.tool, 'move');
handlers.win_keydown({ key: '2', code: 'Digit2' });
assert.equal(sb.S.tool, 'move');
handlers.win_keydown({ key: '1', code: 'Digit1' });
assert.equal(sb.S.tool, 'roll');
handlers.win_keydown({ key: '5', code: 'Digit5' });
assert.equal(sb.S.tool, 'firework');
console.log('自訂快捷鍵 ✔');

// 放煙火工具：點擊天空後升空並炸開粒子
handlers.pointerdown({ clientX: 400, clientY: 180, pointerId: 1 }); handlers.pointerup();
assert(sb.S.rockets.length >= 1, 'rocket should launch');
tick(90);
assert(sb.S.fwParticles.length > 10, 'firework should burst into particles');
console.log('放煙火工具 ✔');

// 依時區計算跨年階段：同一 UTC 時刻在不同時區呈現不同階段
const utcMoment = new Date('2026-12-31T15:59:55.000Z');
const tokyo = sb.S.getNewYearState(utcMoment, 'Asia/Tokyo');       // 2027-01-01 00:59:55
const taipei = sb.S.getNewYearState(utcMoment, 'Asia/Taipei');     // 2026-12-31 23:59:55
const nyc = sb.S.getNewYearState(utcMoment, 'America/New_York');   // 2026-12-31 10:59:55
assert.equal(tokyo.phase, 'newyear_day');
assert.equal(tokyo.targetYear, 2027);
assert.equal(taipei.phase, 'countdown');
assert.equal(taipei.count, 5);
assert.equal(taipei.targetYear, 2027);
assert.equal(nyc.phase, 'eve');
assert.equal(nyc.targetYear, 2027);

const taipeiMidnight = sb.S.getNewYearState(new Date('2026-12-31T16:00:10.000Z'), 'Asia/Taipei');
assert.equal(taipeiMidnight.phase, 'celebration');
assert.equal(taipeiMidnight.targetYear, 2027);

const normalDay = sb.S.getNewYearState(new Date('2026-12-28T08:00:00.000Z'), 'Asia/Taipei');
assert.equal(normalDay.phase, 'normal');
assert.equal(normalDay.targetYear, 2027);

const fallbackTz = sb.S.getNewYearState(utcMoment, 'Invalid/Timezone');
assert(fallbackTz.timeZone && fallbackTz.timeZone !== 'Invalid/Timezone', 'invalid timezone falls back safely');
console.log('跨年時區計算 ✔');

// 預覽跨年倒數：從 countdown 走到 celebration 並自動施放煙火
sb.S.applySettings({ timezone: 'Asia/Taipei', new_year_enabled: true });
sb.S.startNewYearPreview(new Date('2026-12-28T08:00:00.000Z'));
tick(5);
assert.equal(sb.S.nyState.phase, 'countdown');
assert.equal(sb.S.nyState.targetYear, 2027);
tick(620); // 推進約 10.3 秒，進入午夜慶祝
assert.equal(sb.S.nyState.phase, 'celebration');
assert(sb.S.rockets.length + sb.S.fwParticles.length > 0, 'celebration launches fireworks');
console.log('預覽跨年倒數與煙火秀 ✔');

// 聖誕老人：從一邊飛到另一邊、留下光軌，飛出去就消失
sb.S.spawnSanta();
const startX = sb.S.santa.x;
tick(30);
assert(sb.S.sparks.length > 30, 'light trail');
let frames = 0;
while (sb.S.santa && frames++ < 60 * 30) tick(1);
assert(!sb.S.santa && Math.abs(startX) > 0, 'santa crossed the screen');
console.log('聖誕老人飛過 ✔（', frames, '幀 ）');
