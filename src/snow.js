// 下雪、積雪、堆雪人、聖誕樹。全部畫在一張透明 canvas 上。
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
let trees = [];           // {x, y: 樹根, h, grow: 0~1 種下去的生長動畫, orns: [{fx, fy, color}], star}
let drag = null;          // 移動中的東西 {items, x, y}
let tool = 'roll';        // roll 滾雪球／move 移動／tree 種樹／decorate 裝飾
let building = false;
const ORN_COLORS = ['#e63946', '#f4c430', '#3a86ff', '#ff70a6', '#9b5de5', '#ffffff'];
let ornCount = 0;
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
  updateSanta(dt);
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
  for (const t of trees) {
    t.grow = Math.min(1, t.grow + dt * 1.5);
    if (!t.dragging) t.y = surface(t.x); // 樹根跟著雪面
  }
  for (const b of balls) {
    if (b.dragging) continue;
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
    if (o === b || o.falling || o.dragging || o.y <= b.y) continue; // 只會落在下方的球上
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

// ---- 聖誕樹 ----
const treeH = (t) => t.h * (1 - (1 - t.grow) ** 3);

function inTree(t, x, y) {
  const h = treeH(t), up = t.y - y;
  if (up < 0 || up > h) return false;
  if (up < h * 0.12) return Math.abs(x - t.x) < h * 0.06; // 樹幹
  return Math.abs(x - t.x) < (h - up) / (h * 0.88) * h * 0.34;
}

function decorate(x, y) {
  for (let i = trees.length - 1; i >= 0; i--) {
    const t = trees[i], h = treeH(t);
    if (Math.hypot(x - t.x, y - (t.y - h)) < h * 0.12) { t.star = true; return; }
    if (inTree(t, x, y) && t.y - y > h * 0.15) {
      t.orns.push({ fx: (x - t.x) / h, fy: (t.y - y) / h, color: ORN_COLORS[ornCount++ % ORN_COLORS.length] });
      return;
    }
  }
}

// ---- 移動 ----
function stackOf(b) { // 這顆球和疊在它上面的全部
  const s = [b];
  for (let i = 0; i < s.length; i++) for (const o of balls) if (o.on === s[i] && !s.includes(o)) s.push(o);
  return s;
}

function grab(x, y) {
  const b = [...balls].reverse().find((o) => Math.hypot(x - o.x, y - o.y) < o.r);
  const t = !b && [...trees].reverse().find((o) => inTree(o, x, y));
  const items = b ? stackOf(b) : t ? [t] : null;
  if (!items) return;
  for (const o of items) { o.dragging = true; o.falling = false; }
  drag = { items, x, y };
}

function release() {
  if (!drag) return;
  for (const o of drag.items) o.dragging = false;
  const base = drag.items[0];
  if ('r' in base) { base.falling = true; base.vy = 0; base.on = null; } // 上面的球會跟著掉回去
  drag = null;
}

cv.addEventListener('pointerdown', (e) => {
  if (!building) return;
  const x = e.clientX, y = e.clientY;
  if (tool === 'roll') held = { x, y, r: 8, on: null };
  else if (tool === 'move') grab(x, y);
  else if (tool === 'tree') trees.push({ x, y: surface(x), h: 120 + Math.random() * 70, grow: 0.05, orns: [], star: false });
  else if (tool === 'decorate') decorate(x, y);
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', (e) => {
  if (held) roll(e.clientX, e.clientY, Math.hypot(e.movementX, e.movementY));
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    for (const o of drag.items) { o.x += dx; o.y += dy; }
    drag.x = e.clientX; drag.y = e.clientY;
  }
});
const end = () => { drop(); release(); };
cv.addEventListener('pointerup', end);
cv.addEventListener('pointercancel', end);

// ---- 工具列 ----
const TIPS = {
  roll: '在雪地上按住拖動滾雪球，放開落下・疊兩顆變雪人',
  move: '拖動雪人、雪球或聖誕樹',
  tree: '點一下種一棵聖誕樹',
  decorate: '點聖誕樹掛彩球，點樹頂放星星',
};
const TOOLS = Object.keys(TIPS);
let keys = { ...DEFAULT_KEYS }; // keys.js；在設定視窗改了會從 Rust 推過來
function setTool(name) {
  tool = name;
  document.body.dataset.tool = name;
  for (const btn of document.querySelectorAll('#toolbar button')) btn.classList.toggle('on', btn.dataset.tool === name);
  document.getElementById('tip').textContent = `${TIPS[name]}・${prettyKey(keys.exit)} 離開`;
}
function applyKeys(k) {
  keys = { ...DEFAULT_KEYS, ...k };
  for (const btn of document.querySelectorAll('#toolbar button')) btn.querySelector('kbd').textContent = prettyKey(keys[btn.dataset.tool]);
  setTool(tool);
}
for (const btn of document.querySelectorAll('#toolbar button')) btn.addEventListener('click', () => setTool(btn.dataset.tool));
setTool('roll');

function setBuilding(on) {
  building = on;
  document.body.classList.toggle('build', on);
  if (!on) end();
}

addEventListener('keydown', (e) => {
  if (!building) return;
  const c = comboOf(e);
  if (c === keys.exit) {
    if (T) T.core.invoke('set_build_mode', { on: false }); else setBuilding(false);
    return;
  }
  const t = TOOLS.find((n) => keys[n] === c);
  if (t) setTool(t);
});

if (T) {
  T.core.invoke('get_settings').then((s) => applyKeys(s.keys));
  T.event.listen('settings', (e) => applyKeys(e.payload.keys));
  T.event.listen('build-mode', (e) => setBuilding(e.payload));
  T.event.listen('clear', () => { ground.fill(0); balls = []; trees = []; });
} else {
  // 在一般瀏覽器裡開 index.html 測試：按 B 切換堆雪人模式
  addEventListener('keydown', (e) => { if (e.key === 'b') setBuilding(!building); });
}

// ---- 聖誕老人：偶爾乘著麋鹿雪橇飛過天空，留下一道光 ----
const SANTA_EVERY = 180; // 平均幾秒出現一次
let santa = null;        // {dir: 1 往右／-1 往左, x, y, y0, t, speed}
let sparks = [];         // 光軌粒子 {x, y, vx, vy, life, max, hue}

function spawnSanta() {
  const dir = Math.random() < 0.5 ? 1 : -1;
  santa = { dir, x: dir > 0 ? -300 : W + 300, y0: H * (0.1 + Math.random() * 0.25), t: 0,
            speed: W / 7 + 80, s: Math.min(1.3, Math.max(0.7, H / 900)) };
  santa.y = santa.y0;
}

function updateSanta(dt) {
  if (!santa && Math.random() < dt / SANTA_EVERY) spawnSanta();
  if (santa) {
    const s = santa;
    s.t += dt;
    s.x += s.dir * s.speed * dt;
    s.y = s.y0 + Math.sin(s.t * 1.4) * 28 - s.t * 6; // 上下起伏、慢慢爬升
    for (let n = Math.ceil(dt * 140); n--;) { // 從雪橇尾巴灑出光點
      const max = 0.8 + Math.random() * 1.4;
      sparks.push({ x: s.x - s.dir * 50 * s.s, y: s.y + (8 + Math.random() * 14) * s.s,
                    vx: -s.dir * (20 + Math.random() * 40), vy: (Math.random() - 0.5) * 30,
                    life: max, max, hue: 40 + Math.random() * 25 });
    }
    if (s.dir > 0 ? s.x > W + 300 : s.x < -300) santa = null;
  }
  for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 25 * dt; p.life -= dt; }
  sparks = sparks.filter((p) => p.life > 0);
}

function drawSparks() {
  ctx.globalCompositeOperation = 'lighter';
  for (const p of sparks) {
    const a = p.life / p.max;
    dot(p.x, p.y, 1 + 4 * a, `hsla(${p.hue}, 100%, 65%, ${a * 0.35})`);
    dot(p.x, p.y, 0.6 + 1.4 * a, `hsla(${p.hue}, 100%, 90%, ${a})`);
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawReindeer(x, y, t, red) {
  const leg = Math.sin(t * 14) * 7;
  ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); // 四條腿：前後交錯奔跑
  ctx.moveTo(x + 10, y + 5); ctx.lineTo(x + 14 + leg, y + 20);
  ctx.moveTo(x + 6, y + 5); ctx.lineTo(x + 8 - leg, y + 20);
  ctx.moveTo(x - 12, y + 5); ctx.lineTo(x - 16 - leg, y + 19);
  ctx.moveTo(x - 8, y + 5); ctx.lineTo(x - 8 + leg, y + 19);
  ctx.stroke();
  ctx.fillStyle = '#8b5a33';
  ctx.beginPath(); ctx.ellipse(x, y, 20, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 14, y - 4); ctx.lineTo(x + 22, y - 14); ctx.lineTo(x + 26, y - 10); ctx.lineTo(x + 18, y + 2); ctx.fill(); // 脖子
  ctx.beginPath(); ctx.ellipse(x + 27, y - 14, 8, 5.5, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d9b27c'; ctx.lineWidth = 2; // 鹿角
  ctx.beginPath();
  ctx.moveTo(x + 23, y - 18); ctx.lineTo(x + 18, y - 30); ctx.lineTo(x + 12, y - 33);
  ctx.moveTo(x + 19, y - 27); ctx.lineTo(x + 24, y - 34);
  ctx.stroke();
  dot(x + 27, y - 16, 1.3, '#111');
  if (red) { // 紅鼻子會發光
    ctx.globalCompositeOperation = 'lighter';
    dot(x + 35, y - 13, 9, 'rgba(255, 60, 60, .35)');
    ctx.globalCompositeOperation = 'source-over';
    dot(x + 35, y - 13, 3.5, '#ff3b3b');
  } else dot(x + 35, y - 13, 2.5, '#3a2414');
}

function drawSanta(time) {
  const { x, y, dir, s, t } = santa;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * s, s); // 畫的時候一律朝右，往左飛就鏡像
  const deer = [70, 130, 190].map((dx, i) => [dx, Math.sin(t * 6 + i) * 4 - 6]);
  ctx.strokeStyle = 'rgba(240, 200, 120, .8)'; ctx.lineWidth = 1.2; // 韁繩
  ctx.beginPath();
  for (const [dx, dy] of deer) { ctx.moveTo(-6, -14); ctx.lineTo(dx + 14, dy - 2); }
  ctx.stroke();
  deer.forEach(([dx, dy], i) => drawReindeer(dx, dy, time + i * 0.4, i === 2));
  dot(-36, -14, 15, '#7a5230'); // 禮物袋
  ctx.fillStyle = '#c0392b'; ctx.fillRect(-42, -32, 5, 8);
  dot(-12, -18, 14, '#d62828'); // 聖誕老人
  dot(-6, -36, 8, '#f6c9a8');
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-14, -34); ctx.quadraticCurveTo(-6, -14, 4, -32); ctx.fill(); // 鬍子
  ctx.fillStyle = '#d62828';
  ctx.beginPath(); ctx.moveTo(-15, -40); ctx.lineTo(-20, -56); ctx.lineTo(3, -40); ctx.fill(); // 帽子
  ctx.fillStyle = '#fff'; ctx.fillRect(-16, -42, 20, 4);
  dot(-20, -56, 3.5, '#fff');
  ctx.fillStyle = '#b3001b'; // 雪橇
  ctx.beginPath();
  ctx.moveTo(-55, -10); ctx.lineTo(18, -10); ctx.quadraticCurveTo(30, -10, 28, 4);
  ctx.lineTo(24, 14); ctx.lineTo(-48, 14); ctx.quadraticCurveTo(-58, 4, -55, -10);
  ctx.fill();
  ctx.strokeStyle = '#f4c430'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-58, 22); ctx.lineTo(28, 22); ctx.quadraticCurveTo(44, 22, 40, 10); ctx.stroke(); // 滑板
  ctx.beginPath(); ctx.moveTo(-40, 14); ctx.lineTo(-40, 22); ctx.moveTo(14, 14); ctx.lineTo(14, 22); ctx.stroke();
  ctx.restore();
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

function drawTree(t, time) {
  const h = treeH(t), { x, y } = t;
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(x - h * 0.05, y - h * 0.14, h * 0.1, h * 0.14);
  for (let i = 0; i < 3; i++) { // 三層樹葉，由下往上
    const bottom = y - h * (0.12 + i * 0.24), top = bottom - h * 0.42, half = h * 0.34 * (1 - i * 0.24);
    ctx.fillStyle = ['#1f6f43', '#24804d', '#2a9158'][i];
    ctx.beginPath(); ctx.moveTo(x - half, bottom); ctx.lineTo(x, top); ctx.lineTo(x + half, bottom); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, .85)'; // 樹枝上的積雪
    ctx.lineWidth = Math.max(2, h * 0.02);
    ctx.beginPath(); ctx.moveTo(x - half, bottom); ctx.quadraticCurveTo(x, bottom - h * 0.05, x + half, bottom); ctx.stroke();
  }
  t.orns.forEach((o, i) => {
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(time * 3 + i * 1.7); // 一閃一閃
    dot(x + o.fx * h, y - o.fy * h, Math.max(3, h * 0.035), o.color);
    ctx.globalAlpha = 1;
    dot(x + o.fx * h - h * 0.01, y - o.fy * h - h * 0.01, Math.max(1, h * 0.01), 'rgba(255,255,255,.8)');
  });
  if (t.star) {
    const cy = y - h * 0.98, R = h * 0.08;
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.45 : R;
      ctx.lineTo(x + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
  }
}

function draw(time = 0) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255, 255, 255, .9)';
  for (const f of flakes) { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); }
  drawSparks();
  if (santa) drawSanta(time);
  drawGround();
  for (const t of trees) drawTree(t, time);
  for (const b of balls) drawBall(b);
  // 疊在別顆上、上面又沒有球的就是雪人頭
  for (const b of balls) if (b.on && !b.falling && !balls.some((o) => o.on === b)) drawSnowman(b);
  if (held) drawBall(held);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt, now / 1000);
  draw(now / 1000);
  requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
