// High-DPI canvas particle system, energy arcs, and floating combat text.

import { TABLE_HEIGHT, TABLE_WIDTH } from './config.js';
import { createRng } from './random.js';

export function createFxSystem(seed = 19) {
  const rng = createRng(seed);
  return {
    rng,
    particles: [],
    arcs: [],
    floats: [],
    shakeTime: 0,
    shakePower: 0,
  };
}

export function spawnBurst(fx, x, y, color, count = 18, speed = 220) {
  for (let i = 0; i < count; i += 1) {
    const angle = fx.rng() * Math.PI * 2;
    const vel = speed * (0.35 + fx.rng() * 0.85);
    fx.particles.push({
      x,
      y,
      vx: Math.cos(angle) * vel,
      vy: Math.sin(angle) * vel - 20,
      gravity: 160,
      size: 2.5 + fx.rng() * 4.5,
      color,
      alpha: 1,
      life: 0,
      maxLife: 0.45 + fx.rng() * 0.45,
      shape: i % 3 === 0 ? 'diamond' : 'circle',
    });
  }
}

export function spawnArc(fx, x1, y1, x2, y2, color) {
  fx.arcs.push({
    x1,
    y1,
    x2,
    y2,
    cx: (x1 + x2) / 2 + (fx.rng() - 0.5) * 90,
    cy: (y1 + y2) / 2 - 45,
    color,
    life: 0,
    maxLife: 0.55,
  });
}

export function spawnFloatingText(fx, x, y, text, color = '#fef08a') {
  fx.floats.push({
    x,
    y,
    vy: -48,
    text,
    color,
    life: 0,
    maxLife: 1.05,
  });
}

export function spawnVictoryFlourish(fx) {
  const palette = ['#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#fde68a'];
  for (let i = 0; i < 64; i += 1) {
    const x = 140 + fx.rng() * (TABLE_WIDTH - 280);
    const y = 80 + fx.rng() * 240;
    fx.particles.push({
      x,
      y,
      vx: (fx.rng() - 0.5) * 180,
      vy: -80 - fx.rng() * 140,
      gravity: 210,
      size: 4 + fx.rng() * 5,
      color: palette[i % palette.length],
      alpha: 1,
      life: 0,
      maxLife: 1.4 + fx.rng() * 0.9,
      shape: 'diamond',
    });
  }
}

export function spawnDefeatEmbers(fx) {
  const palette = ['#ef4444', '#f97316', '#991b1b', '#fca5a5'];
  for (let i = 0; i < 48; i += 1) {
    const x = 120 + fx.rng() * (TABLE_WIDTH - 240);
    const y = TABLE_HEIGHT - 120 - fx.rng() * 340;
    fx.particles.push({
      x,
      y,
      vx: (fx.rng() - 0.5) * 65,
      vy: -55 - fx.rng() * 85,
      gravity: -25,
      size: 2.5 + fx.rng() * 4,
      color: palette[i % palette.length],
      alpha: 0.9,
      life: 0,
      maxLife: 1.3 + fx.rng() * 0.8,
      shape: 'circle',
    });
  }
}

export function triggerShake(fx, power = 6, duration = 0.22) {
  fx.shakePower = Math.max(fx.shakePower, power);
  fx.shakeTime = Math.max(fx.shakeTime, duration);
}

export function stepFx(fx, dt) {
  if (fx.shakeTime > 0) fx.shakeTime = Math.max(0, fx.shakeTime - dt);

  for (let i = fx.particles.length - 1; i >= 0; i -= 1) {
    const p = fx.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      fx.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.alpha = 1 - p.life / p.maxLife;
  }

  for (let i = fx.arcs.length - 1; i >= 0; i -= 1) {
    const a = fx.arcs[i];
    a.life += dt;
    if (a.life >= a.maxLife) fx.arcs.splice(i, 1);
  }

  for (let i = fx.floats.length - 1; i >= 0; i -= 1) {
    const f = fx.floats[i];
    f.life += dt;
    if (f.life >= f.maxLife) {
      fx.floats.splice(i, 1);
      continue;
    }
    f.y += f.vy * dt;
  }
}

export function renderFx(fx, ctx) {
  ctx.clearRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

  for (const arc of fx.arcs) {
    const t = arc.life / arc.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 4 * (1 - t * 0.5);
    ctx.shadowColor = arc.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    ctx.quadraticCurveTo(arc.cx, arc.cy, arc.x2, arc.y2);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of fx.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    if (p.shape === 'diamond') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 4);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  for (const f of fx.floats) {
    const t = f.life / f.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.font = '800 22px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(7, 13, 18, 0.92)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}
