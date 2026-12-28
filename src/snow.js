// 下雪、積雪、堆雪人、聖誕樹、跨年倒數與煙火。全部畫在一張透明 canvas 上。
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
let tool = 'roll';        // roll 滾雪球／move 移動／tree 種樹／decorate 裝飾／firework 放煙火
let building = false;
const ORN_COLORS = ['#e63946', '#f4c430', '#3a86ff', '#ff70a6', '#9b5de5', '#ffffff'];
let ornCount = 0;
let last = performance.now();

// ---- 跨年與時區狀態 ----
let nyTimezone = 'auto';  // 'auto'（系統時區）或 IANA 時區字串（例如 'Asia/Taipei'）
let nyEnabled = true;
let nyPreview = null;     // {t: -10..30, targetYear, timeZone}
let nyState = { phase: 'normal', targetYear: new Date().getFullYear() + 1, timeZone: 'UTC' };
let lastNyPhase = 'normal';
let lastCountdownNum = null;
let lastHudText = '';

const FW_HUES = [42, 48, 355, 330, 195, 270, 150, 22];
const FW_STYLES = ['chrysanthemum', 'willow', 'ring', 'double', 'twinkle'];
const MAX_FW_PARTICLES = 900;
let rockets = [];         // {x, y, vx, vy, tx, ty, hue, style}
let fwParticles = [];     // {x, y, px, py, vx, vy, life, max, hue, sat, light, drag, grav, twinkle, size}

const newFlake = (anywhere) => {
  const r = 1 + Math.random() ** 2 * 3;
  return { x: Math.random() * W, y: anywhere ? Math.random() * H : -6, r,
           vy: 25 + r * 18 + Math.random() * 15, phase: Math.random() * 6.28,
           gold: Math.random() < 0.22 };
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

// ---- 時區與跨年計算 ----
function resolveTimeZone(tz) {
  if (tz && tz !== 'auto') {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return tz;
    } catch {}
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function getZonedParts(date, tz) {
  const resolved = resolveTimeZone(tz);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: resolved,
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);
  const m = {};
  for (const p of parts) if (p.type !== 'literal') m[p.type] = Number(p.value);
  return {
    timeZone: resolved,
    year: m.year,
    month: m.month,
    day: m.day,
    hour: m.hour % 24,
    minute: m.minute,
    second: m.second,
    ms: date.getMilliseconds(),
  };
}

function getNewYearState(now = new Date(), tz = nyTimezone) {
  const p = getZonedParts(now, tz);
  if (p.month === 12 && p.day === 31) {
    const secIntoDay = p.hour * 3600 + p.minute * 60 + p.second + p.ms / 1000;
    const remaining = Math.max(0, 86400 - secIntoDay);
    const targetYear = p.year + 1;
    if (remaining <= 10) {
      const count = Math.max(1, Math.ceil(remaining));
      return {
        phase: 'countdown', targetYear, timeZone: p.timeZone,
        remaining, count, frac: remaining - Math.floor(remaining),
      };
    }
    return { phase: 'eve', targetYear, timeZone: p.timeZone, remaining };
  }
  if (p.month === 1 && p.day === 1) {
    const elapsed = p.hour * 3600 + p.minute * 60 + p.second + p.ms / 1000;
    if (elapsed < 180) {
      return { phase: 'celebration', targetYear: p.year, timeZone: p.timeZone, elapsed };
    }
    return { phase: 'newyear_day', targetYear: p.year, timeZone: p.timeZone, elapsed };
  }
  const targetYear = (p.month === 1 && p.day <= 7) ? p.year : p.year + 1;
  return { phase: 'normal', targetYear, timeZone: p.timeZone };
}

function fmtHMS(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return [h, m, r].map((n) => String(n).padStart(2, '0')).join(':');
}

function startNewYearPreview(now = new Date()) {
  const st = getNewYearState(now, nyTimezone);
  nyPreview = { t: -10, targetYear: st.targetYear, timeZone: st.timeZone };
  lastCountdownNum = null;
}

function updateHud(st) {
  const hud = document.getElementById('ny-hud');
  if (!hud || !hud.classList) return;
  const show = st.phase === 'eve';
  hud.classList.toggle('on', show);
  if (!show) { lastHudText = ''; return; }
  const text = `🎆 距離 ${st.targetYear} 跨年還有 ${fmtHMS(st.remaining)}|${st.timeZone}`;
  if (text === lastHudText) return;
  lastHudText = text;
  hud.innerHTML = `<span>🎆 距離 ${st.targetYear} 跨年還有 ${fmtHMS(st.remaining)}</span><span class="tz">${st.timeZone}</span>`;
}

// ---- 煙火 ----
function launchFirework(tx, ty, style) {
  const targetX = Math.max(W * 0.08, Math.min(W * 0.92, tx ?? W * (0.14 + Math.random() * 0.72)));
  const maxY = Math.max(H * 0.12, Math.min(H * 0.62, surface(targetX) - 90));
  const targetY = Math.max(H * 0.08, Math.min(maxY, ty ?? H * (0.14 + Math.random() * 0.34)));
  const startX = targetX + (Math.random() - 0.5) * Math.min(120, W * 0.12);
  const startY = H + 8;
  const flight = 0.55 + Math.random() * 0.3;
  const g = 320;
  const vx = (targetX - startX) / flight;
  const vy = (targetY - startY - 0.5 * g * flight * flight) / flight;
  const hue = FW_HUES[Math.floor(Math.random() * FW_HUES.length)] + (Math.random() - 0.5) * 14;
  rockets.push({
    x: startX, y: startY, vx, vy, tx: targetX, ty: targetY,
    hue: (hue + 360) % 360,
    style: style || FW_STYLES[Math.floor(Math.random() * FW_STYLES.length)],
    t: 0, flight,
  });
}

function explodeFirework(x, y, style, hue) {
  if (fwParticles.length > MAX_FW_PARTICLES) return;
  const pushP = (angle, speed, opts = {}) => {
    const max = opts.max ?? (0.9 + Math.random() * 0.7);
    fwParticles.push({
      x, y, px: x, py: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: max, max,
      hue: (opts.hue ?? hue + (Math.random() - 0.5) * 18 + 360) % 360,
      sat: opts.sat ?? 95,
      light: opts.light ?? 64,
      drag: opts.drag ?? 0.96,
      grav: opts.grav ?? 150,
      twinkle: !!opts.twinkle,
      size: opts.size ?? (1.6 + Math.random() * 1.4),
    });
  };

  if (style === 'ring') {
    const n = 36, spd = 150 + Math.random() * 60;
    for (let i = 0; i < n; i++) pushP((i / n) * Math.PI * 2, spd, { drag: 0.965, grav: 110 });
    for (let i = 0; i < 14; i++) pushP(Math.random() * Math.PI * 2, 40 + Math.random() * 50, { hue: 46, light: 82, max: 0.7 });
  } else if (style === 'willow') {
    const n = 54;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      pushP(a, 70 + Math.random() * 140, { hue: 42 + Math.random() * 14, sat: 90, light: 72, drag: 0.945, grav: 210, max: 1.5 + Math.random() * 0.8, size: 1.8 });
    }
  } else if (style === 'double') {
    const hue2 = (hue + 150) % 360;
    for (let i = 0; i < 42; i++) pushP((i / 42) * Math.PI * 2, 175 + Math.random() * 35, { drag: 0.96 });
    for (let i = 0; i < 24; i++) pushP((i / 24) * Math.PI * 2, 95 + Math.random() * 25, { hue: hue2, light: 74, max: 1.0 });
  } else if (style === 'twinkle') {
    const n = 56;
    for (let i = 0; i < n; i++) {
      pushP(Math.random() * Math.PI * 2, 50 + Math.random() * 180, { twinkle: true, light: 74, max: 1.1 + Math.random() * 0.7 });
    }
  } else {
    // chrysanthemum
    const n = 64;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.1;
      pushP(a, 80 + Math.random() * 160, { drag: 0.958, grav: 145 });
    }
  }
}

function updateFireworks(dt) {
  const g = 320;
  const nextRockets = [];
  for (const r of rockets) {
    r.t += dt;
    r.vy += g * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    // 上升尾跡火花
    if (fwParticles.length < MAX_FW_PARTICLES) {
      fwParticles.push({
        x: r.x, y: r.y, px: r.x, py: r.y,
        vx: (Math.random() - 0.5) * 24, vy: 30 + Math.random() * 30,
        life: 0.28, max: 0.28, hue: 45, sat: 100, light: 80, drag: 0.94, grav: 80, twinkle: false, size: 1.4,
      });
    }
    if (r.t >= r.flight || r.y <= r.ty) explodeFirework(r.x, r.y, r.style, r.hue);
    else nextRockets.push(r);
  }
  rockets = nextRockets;

  const dragPow = dt * 60;
  for (const p of fwParticles) {
    p.px = p.x; p.py = p.y;
    const d = Math.pow(p.drag, dragPow);
    p.vx *= d; p.vy = p.vy * d + p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.life -= dt;
  }
  fwParticles = fwParticles.filter((p) => p.life > 0);
}

function updateNewYear(dt, now = new Date()) {
  if (nyPreview) {
    nyPreview.t += dt;
    if (nyPreview.t < 0) {
      const rem = -nyPreview.t;
      nyState = {
        phase: 'countdown', targetYear: nyPreview.targetYear, timeZone: nyPreview.timeZone,
        remaining: rem, count: Math.max(1, Math.ceil(rem)), frac: rem - Math.floor(rem),
      };
    } else if (nyPreview.t < 30) {
      nyState = {
        phase: 'celebration', targetYear: nyPreview.targetYear, timeZone: nyPreview.timeZone,
        elapsed: nyPreview.t,
      };
    } else {
      nyPreview = null;
      nyState = nyEnabled ? getNewYearState(now, nyTimezone) : { phase: 'normal', targetYear: nyState.targetYear, timeZone: resolveTimeZone(nyTimezone) };
    }
  } else if (nyEnabled) {
    nyState = getNewYearState(now, nyTimezone);
  } else {
    nyState = { phase: 'normal', targetYear: now.getFullYear() + 1, timeZone: resolveTimeZone(nyTimezone) };
  }

  // 倒數每秒跳動時灑出金色星火
  if (nyState.phase === 'countdown') {
    if (nyState.count !== lastCountdownNum) {
      lastCountdownNum = nyState.count;
      const cx = W * 0.5, cy = H * 0.36;
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2, spd = 45 + Math.random() * 95;
        fwParticles.push({
          x: cx, y: cy, px: cx, py: cy,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          life: 0.55, max: 0.55, hue: 44 + Math.random() * 14, sat: 100, light: 78,
          drag: 0.94, grav: 90, twinkle: true, size: 1.8,
        });
      }
    }
  } else {
    lastCountdownNum = null;
  }

  // 剛跨過午夜的瞬間：齊發開場煙火！
  if (nyState.phase === 'celebration' && lastNyPhase !== 'celebration') {
    for (let i = 0; i < 5; i++) {
      launchFirework(W * (0.18 + i * 0.16), H * (0.18 + (i % 2) * 0.1));
    }
  }
  if (nyState.phase === 'celebration') {
    const rate = nyState.elapsed < 20 ? 1.8 : 0.95;
    if (Math.random() < dt * rate) launchFirework();
  } else if (nyState.phase === 'newyear_day') {
    if (Math.random() < dt / 25) launchFirework();
  }

  lastNyPhase = nyState.phase;
  updateHud(nyState);
  updateFireworks(dt);
}

function update(dt, t) {
  updateSanta(dt);
  updateNewYear(dt);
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
  else if (tool === 'firework') launchFirework(x, y);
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
  firework: '點天空任何地方發射跨年煙火',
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
function applySettings(s) {
  if (!s) return;
  if (s.keys) applyKeys(s.keys);
  if (typeof s.timezone === 'string' && s.timezone) nyTimezone = s.timezone;
  if (typeof s.new_year_enabled === 'boolean') nyEnabled = s.new_year_enabled;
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
  T.core.invoke('get_settings').then((s) => applySettings(s));
  T.event.listen('settings', (e) => applySettings(e.payload));
  T.event.listen('build-mode', (e) => setBuilding(e.payload));
  T.core.invoke('is_dev').then((dev) => {
    if (dev) T.event.listen('preview-new-year', () => startNewYearPreview());
  });
  T.event.listen('clear', () => { ground.fill(0); balls = []; trees = []; rockets = []; fwParticles = []; nyPreview = null; });
} else {
  // 在一般瀏覽器裡開 index.html 測試：按 B 切換堆雪人模式，按 N 預覽跨年倒數
  addEventListener('keydown', (e) => {
    if (e.key === 'b') setBuilding(!building);
    else if (e.key === 'n') startNewYearPreview();
  });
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

function drawFireworks(time) {
  if (!rockets.length && !fwParticles.length) return;
  ctx.globalCompositeOperation = 'lighter';
  for (const r of rockets) {
    dot(r.x, r.y, 4.5, `hsla(${r.hue}, 100%, 75%, .45)`);
    dot(r.x, r.y, 2, '#fff9e6');
  }
  ctx.lineCap = 'round';
  for (const p of fwParticles) {
    let a = Math.max(0, p.life / p.max);
    if (p.twinkle && a < 0.45) a *= 0.35 + 0.65 * Math.abs(Math.sin(time * 28 + p.hue));
    ctx.strokeStyle = `hsla(${p.hue}, ${p.sat}%, ${p.light}%, ${a * 0.78})`;
    ctx.lineWidth = Math.max(0.8, p.size * a);
    ctx.beginPath();
    ctx.moveTo(p.px, p.py);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    dot(p.x, p.y, Math.max(0.6, p.size * 0.65 * a), `hsla(${p.hue}, 100%, 92%, ${a})`);
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawNewYearOverlay(time) {
  if (nyState.phase === 'countdown') {
    const cx = W * 0.5, cy = H * 0.36;
    const pop = 1 + 0.22 * (nyState.frac ** 2);
    const numSize = Math.round(Math.min(W, H) * 0.22);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${numSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.shadowColor = 'rgba(255, 195, 60, .85)';
    ctx.shadowBlur = 34;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(20, 28, 48, .55)';
    ctx.strokeText(String(nyState.count), 0, 0);
    const g = ctx.createLinearGradient(0, -numSize * 0.5, 0, numSize * 0.5);
    g.addColorStop(0, '#fffdf0');
    g.addColorStop(0.55, '#ffe082');
    g.addColorStop(1, '#ff9f43');
    ctx.fillStyle = g;
    ctx.fillText(String(nyState.count), 0, 0);
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 18px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.shadowColor = 'rgba(0, 0, 0, .65)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(255, 246, 214, .95)';
    ctx.fillText(`即將迎接 ${nyState.targetYear} · ${nyState.timeZone}`, cx, cy + numSize * 0.62);
    ctx.restore();
    return;
  }

  if (nyState.phase === 'celebration' && nyState.elapsed < 22) {
    const e = nyState.elapsed;
    const alpha = e < 0.8 ? e / 0.8 : e > 18 ? Math.max(0, (22 - e) / 4) : 1;
    const floatY = Math.sin(time * 2.2) * 5;
    const cx = W * 0.5, cy = H * 0.34 + floatY;
    const titleSize = Math.round(Math.max(34, Math.min(W * 0.068, 76)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${titleSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.shadowColor = 'rgba(255, 185, 45, .8)';
    ctx.shadowBlur = 28;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(18, 24, 42, .65)';
    const title = `HAPPY NEW YEAR ${nyState.targetYear}`;
    ctx.strokeText(title, cx, cy);
    const g = ctx.createLinearGradient(0, cy - titleSize * 0.5, 0, cy + titleSize * 0.5);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#ffe58f');
    g.addColorStop(1, '#ff9f43');
    ctx.fillStyle = g;
    ctx.fillText(title, cx, cy);

    ctx.font = `600 ${Math.round(titleSize * 0.38)}px system-ui, -apple-system, "Segoe UI", "Noto Sans TC", sans-serif`;
    ctx.shadowColor = 'rgba(0, 0, 0, .7)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#fff9e6';
    ctx.fillText(`✨ 新年快樂 · ${nyState.timeZone} ✨`, cx, cy + titleSize * 0.78);
    ctx.restore();
  }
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
  const festive = nyState.phase === 'celebration' || nyState.phase === 'newyear_day';
  for (const f of flakes) {
    ctx.fillStyle = festive && f.gold ? 'rgba(255, 232, 165, .92)' : 'rgba(255, 255, 255, .9)';
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
  }
  drawFireworks(time);
  drawSparks();
  if (santa) drawSanta(time);
  drawNewYearOverlay(time);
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
