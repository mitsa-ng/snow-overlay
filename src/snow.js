// 下雪、積雪、堆雪人。全部畫在一張透明 canvas 上。
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const T = window.__TAURI__;

const COL = 4;            // 積雪高度每 4px 一格
const PILE_PER_FLAKE = 10; // 每片雪落地增加的高度（調大積得快）
const MAX_BALL = 140;
const GRAVITY = 1800;

let W, H, ground, maxPile;
let flakes = [];
let balls = [];           // {x, y, r, vy, falling, on: 底下那顆球或 null}
let held = null;          // 正在滾的雪球
let building = false;
let last = performance.now();

const newFlake = (anywhere) => {
  const r = 1 + Math.random() ** 2 * 3;
  return { x: Math.random() * W, y: anywhere ? Math.random() * H : -6, r,
           vy: 25 + r * 18 + Math.random() * 15, phase: Math.random() * 6.28 };
};

function resize() {
  const dpr = devicePixelRatio || 1;
  W = innerWidth; H = innerHeight; maxPile = H * 0.22;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const old = ground;
  ground = new Float32Array(Math.ceil(W / COL) + 1);
  if (old) ground.set(old.subarray(0, Math.min(ground.length, old.length)));
  const want = Math.round(W * H / 8000);
  while (flakes.length < want) flakes.push(newFlake(true));
  flakes.length = want;
}

const col = (x) => Math.max(0, Math.min(ground.length - 1, Math.floor(x / COL)));
const surface = (x) => H - ground[col(x)];

function update(dt, t) {
  const wind = Math.sin(t * 0.07) * 25;
  for (const f of flakes) {
    f.y += f.vy * dt;
    f.x += (wind + Math.sin(t * 1.3 + f.phase) * 12) * dt;
    if (f.x < 0) f.x += W; else if (f.x > W) f.x -= W;
    const hitBall = balls.some((b) => !b.falling && Math.hypot(f.x - b.x, f.y - b.y) < b.r);
    if (f.y >= surface(f.x) || hitBall) {
      if (!hitBall) ground[col(f.x)] = Math.min(maxPile, ground[col(f.x)] + PILE_PER_FLAKE * f.r / 2);
      Object.assign(f, newFlake(false));
    }
  }
  // 積雪往兩邊滑，避免變成一根根柱子
  for (let i = 0; i < ground.length - 1; i++) {
    const d = ground[i] - ground[i + 1];
    if (Math.abs(d) > 1.5) { ground[i] -= d * 0.2; ground[i + 1] += d * 0.2; }
  }
  for (const b of balls) {
    // 底下的雪被挖走或滑走、或底下那顆球在掉，就跟著往下掉
    const unsupported = b.on ? b.on.falling : b.y < surface(b.x) - b.r * 0.85 - 1;
    if (!b.falling && unsupported) { b.falling = true; b.vy = 0; b.on = null; }
    if (b.falling) fall(b, dt);
  }
}

function fall(b, dt) {
  b.vy += GRAVITY * dt;
  b.y += b.vy * dt;
  let restY = surface(b.x) - b.r * 0.85, on = null;
  for (const o of balls) {
    if (o === b || o.falling || o.y <= b.y) continue; // 只會落在下方的球上
    const reach = (b.r + o.r) * 0.9, dx = b.x - o.x;
    if (Math.abs(dx) >= reach) continue;
    const y = o.y - Math.sqrt(reach * reach - dx * dx);
    if (y < restY) { restY = y; on = o; }
  }
  if (b.y >= restY) {
    b.y = restY; b.falling = false; b.on = on;
    if (on && Math.abs(b.x - on.x) < on.r * 0.6) { // 疊得夠正就對齊，像個雪人
      b.x = on.x;
      b.y = on.y - (b.r + on.r) * 0.9;
    }
  }
}

// ---- 堆雪人 ----
function roll(x, y, dist) {
  held.x = x;
  held.y = Math.min(y, surface(x) - held.r * 0.8);
  if (held.y + held.r < surface(x) - 6) return; // 沒碰到雪地就不會變大
  let taken = 0;
  for (let i = col(x - held.r); i <= col(x + held.r); i++) {
    const take = Math.min(ground[i], dist * 0.3);
    ground[i] -= take; taken += take;
  }
  held.r = Math.min(MAX_BALL, Math.sqrt(held.r ** 2 + taken * COL / Math.PI));
  held.y = Math.min(y, surface(x) - held.r * 0.8);
}

function drop() {
  if (!held) return;
  held.falling = true; held.vy = 0;
  balls.push(held);
  held = null;
}

cv.addEventListener('pointerdown', (e) => {
  if (!building) return;
  held = { x: e.clientX, y: e.clientY, r: 8, on: null };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', (e) => {
  if (held) roll(e.clientX, e.clientY, Math.hypot(e.movementX, e.movementY));
});
cv.addEventListener('pointerup', drop);
cv.addEventListener('pointercancel', drop);

function setBuilding(on) {
  building = on;
  document.body.classList.toggle('build', on);
  if (!on) drop();
}

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !building) return;
  if (T) T.core.invoke('set_build_mode', { on: false }); else setBuilding(false);
});

if (T) {
  T.event.listen('build-mode', (e) => setBuilding(e.payload));
  T.event.listen('clear', () => { ground.fill(0); balls = []; });
} else {
  // 在一般瀏覽器裡開 index.html 測試：按 B 切換堆雪人模式
  addEventListener('keydown', (e) => { if (e.key === 'b') setBuilding(!building); });
}

// ---- 繪圖 ----
function drawGround() {
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i < ground.length; i++) ctx.lineTo(i * COL, H - ground[i]);
  ctx.lineTo(W, H);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, H - maxPile, 0, H);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#dbe6f3');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(150, 175, 205, .6)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawBall(b) {
  const g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#cfdceb');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
}

function dot(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function drawSnowman(head) {
  const { x, y, r } = head;
  dot(x - r * 0.3, y - r * 0.2, Math.max(1.5, r * 0.09), '#222');
  dot(x + r * 0.3, y - r * 0.2, Math.max(1.5, r * 0.09), '#222');
  ctx.fillStyle = '#f08a24'; // 紅蘿蔔鼻子
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.08); ctx.lineTo(x + r * 0.55, y + r * 0.04); ctx.lineTo(x, y + r * 0.12);
  ctx.fill();
  for (let i = -2; i <= 2; i++) dot(x + i * r * 0.13, y + r * 0.4 - Math.abs(i) * r * 0.06, Math.max(1, r * 0.05), '#333');
  const body = head.on; // 身體：樹枝手和鈕扣
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = Math.max(2, body.r * 0.06);
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(body.x + s * body.r * 0.8, body.y - body.r * 0.2);
    ctx.lineTo(body.x + s * body.r * 1.6, body.y - body.r * 0.75);
    ctx.stroke();
  }
  for (let i = 0; i < 3; i++) dot(body.x, body.y - body.r * 0.35 + i * body.r * 0.3, Math.max(1.5, body.r * 0.07), '#333');
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255, 255, 255, .9)';
  for (const f of flakes) { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); }
  drawGround();
  for (const b of balls) drawBall(b);
  // 疊在別顆上、上面又沒有球的就是雪人頭
  for (const b of balls) if (b.on && !b.falling && !balls.some((o) => o.on === b)) drawSnowman(b);
  if (held) drawBall(held);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt, now / 1000);
  draw();
  requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
