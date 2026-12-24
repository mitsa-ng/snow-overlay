// 無頭測試：積雪 → 滾雪球 → 疊成雪人 → 移動雪人 → 種樹、裝飾。執行：node test_snow.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';

const handlers = {}, ctx2d = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
const canvas = { getContext: () => ctx2d, addEventListener: (n, f) => (handlers[n] = f), setPointerCapture() {} };
let rafCb;
const sb = {
  document: { getElementById: (id) => (id === 'c' ? canvas : {}), querySelectorAll: () => [], body: { classList: { toggle() {} }, dataset: {} } },
  innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  performance: { now: () => 0 }, requestAnimationFrame: (f) => (rafCb = f),
  addEventListener: (n, f) => { const prev = handlers['win_' + n]; handlers['win_' + n] = (e) => { prev?.(e); f(e); }; }, navigator: { userAgent: 'Mac' }, Math, Float32Array, Object,
};
sb.window = sb;
vm.createContext(sb);
vm.runInContext(readFileSync('src/keys.js', 'utf8') + readFileSync('src/snow.js', 'utf8') +
  ';globalThis.S={get ground(){return ground},get balls(){return balls},get trees(){return trees},get tool(){return tool},get santa(){return santa},get sparks(){return sparks},setTool,applyKeys,spawnSanta}', sb);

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
console.log('自訂快捷鍵 ✔');

// 聖誕老人：從一邊飛到另一邊、留下光軌，飛出去就消失
sb.S.spawnSanta();
const startX = sb.S.santa.x;
tick(30);
assert(sb.S.sparks.length > 30, 'light trail');
let frames = 0;
while (sb.S.santa && frames++ < 60 * 30) tick(1);
assert(!sb.S.santa && Math.abs(startX) > 0, 'santa crossed the screen');
console.log('聖誕老人飛過 ✔（', frames, '幀 ）');
