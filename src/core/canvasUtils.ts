import type { ThemePalette } from '../types/game';

export interface Point {
  x: number;
  y: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface PulseRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

export interface TrailNode {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

/**
 * Resizes a canvas element for crisp HiDPI rendering and returns CSS pixel dimensions.
 */
export function resizeHiDPICanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): { width: number; height: number; dpr: number } {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 3);

  const targetW = Math.round(width * dpr);
  const targetH = Math.round(height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width, height, dpr };
}

/**
 * Exact continuous collision check between segment AB and circle (cx, cy, r).
 * Prevents high-speed mouse flicks from tunneling through small dots.
 */
export function segmentIntersectsCircle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  r: number
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const fx = ax - cx;
  const fy = ay - cy;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) {
    return fx * fx + fy * fy <= r * r;
  }
  let t = -(fx * dx + fy * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const closestX = ax + t * dx;
  const closestY = ay + t * dy;
  const distSq = (closestX - cx) * (closestX - cx) + (closestY - cy) * (closestY - cy);
  return distSq <= r * r;
}

/** Converts hex color (#RRGGBB or #RGB) to rgba string */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  let r = 255;
  let g = 255;
  let b = 255;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (clean.length >= 6) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  }
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(255,255,255,${alpha})`;
  }
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Compute relative luminance (0..1) of a hex color */
export function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Shift brightness of hex color by delta (-255..255) */
export function shiftHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(parseInt(full.slice(0, 2), 16) + delta);
  const g = clamp(parseInt(full.slice(2, 4), 16) + delta);
  const b = clamp(parseInt(full.slice(4, 6), 16) + delta);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/** Computes canvas shadowBlur scaled by theme glowIntensity */
export function glowBlur(theme: ThemePalette, basePx: number): number {
  if (theme.glowIntensity <= 0) return 0;
  return (theme.glowIntensity / 100) * basePx;
}

/** Draws subtle animated cyber grid background when theme.showGrid is enabled */
export function drawArenaBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: ThemePalette,
  timeSec: number
): void {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  if (theme.showGrid) {
    const step = 48;
    const driftY = (timeSec * 12) % step;
    ctx.save();
    ctx.strokeStyle = hexToRgba(theme.primary, 0.06);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = driftY - step; y <= height; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    // Subtle radial vignette glow from center
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.1,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.65
    );
    grad.addColorStop(0, hexToRgba(theme.accent, 0.045));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

/** Updates and draws cursor ribbon trail */
export function updateAndDrawTrail(
  ctx: CanvasRenderingContext2D,
  trail: TrailNode[],
  dt: number,
  theme: ThemePalette,
  color?: string
): void {
  for (let i = trail.length - 1; i >= 0; i--) {
    trail[i].age += dt;
    if (trail[i].age >= trail[i].maxAge) {
      trail.splice(i, 1);
    }
  }
  if (!theme.cursorTrail || trail.length < 2) return;

  const trailColor = color ?? theme.primary;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const blur = glowBlur(theme, 12);
  if (blur > 0) {
    ctx.shadowColor = trailColor;
    ctx.shadowBlur = blur;
  }

  for (let i = 1; i < trail.length; i++) {
    const prev = trail[i - 1];
    const curr = trail[i];
    const t = 1 - curr.age / curr.maxAge;
    if (t <= 0) continue;
    ctx.strokeStyle = hexToRgba(trailColor, t * 0.55);
    ctx.lineWidth = Math.max(1, t * 4.2);
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(curr.x, curr.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Spawns burst particles at (x,y) */
export function spawnBurst(
  particles: Particle[],
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin: number,
  speedMax: number,
  lifeSec: number,
  sizeMin = 1.5,
  sizeMax = 3.5
): void {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      maxLife: lifeSec * (0.7 + Math.random() * 0.6),
      size: sizeMin + Math.random() * (sizeMax - sizeMin),
      color,
    });
  }
}

/** Updates and renders particles + expanding pulse rings */
export function updateAndDrawEffects(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  rings: PulseRing[],
  dt: number,
  theme: ThemePalette
): void {
  const blur = glowBlur(theme, 10);

  // Expanding rings
  for (let i = rings.length - 1; i >= 0; i--) {
    const ring = rings[i];
    ring.life += dt;
    if (ring.life >= ring.maxLife) {
      rings.splice(i, 1);
      continue;
    }
    const p = ring.life / ring.maxLife;
    const eased = 1 - Math.pow(1 - p, 3);
    const r = ring.radius + (ring.maxRadius - ring.radius) * eased;
    ctx.save();
    ctx.strokeStyle = hexToRgba(ring.color, (1 - p) * 0.85);
    ctx.lineWidth = Math.max(0.5, ring.lineWidth * (1 - p * 0.6));
    if (blur > 0) {
      ctx.shadowColor = ring.color;
      ctx.shadowBlur = blur;
    }
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life += dt;
    if (pt.life >= pt.maxLife) {
      particles.splice(i, 1);
      continue;
    }
    const drag = Math.pow(0.08, dt);
    pt.vx *= drag;
    pt.vy *= drag;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;

    const alpha = 1 - pt.life / pt.maxLife;
    ctx.save();
    ctx.fillStyle = hexToRgba(pt.color, alpha);
    if (blur > 0) {
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = blur * 0.8;
    }
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(0.5, pt.size * alpha), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}
