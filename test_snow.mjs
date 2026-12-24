// 無頭測試：積雪 → 滾雪球 → 疊兩顆變雪人。執行：node test_snow.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';

const handlers = {}, ctx2d = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
const canvas = { getContext: () => ctx2d, addEventListener: (n, f) => (handlers[n] = f), setPointerCapture() {} };
let rafCb;
const sb = {
  document: { getElementById: () => canvas, body: { classList: { toggle() {} } } },
  innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  performance: { now: () => 0 }, requestAnimationFrame: (f) => (rafCb = f),
  addEventListener: (n, f) => (handlers['win_' + n] = f), Math, Float32Array, Object,
};
sb.window = sb;
vm.createContext(sb);
vm.runInContext(readFileSync('src/snow.js', 'utf8') + ';globalThis.S={get ground(){return ground},get balls(){return balls}}', sb);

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
