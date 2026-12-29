import { AudioEngine } from '../core/AudioEngine';
import {
  clamp,
  dist,
  drawArenaBackground,
  glowBlur,
  hexToRgba,
  resizeHiDPICanvas,
  spawnBurst,
  updateAndDrawEffects,
  updateAndDrawTrail,
  type Particle,
  type PulseRing,
  type TrailNode,
} from '../core/canvasUtils';
import type { CursorSnakeResult, GamePhase, ThemePalette } from '../types/game';

interface Segment {
  x: number;
  y: number;
}

interface Orb {
  x: number;
  y: number;
  radius: number;
  phase: number;
  life: number;
}

interface Hazard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  telegraphLeft: number; // >0 = warning ring before active
  nearMissed: boolean;
  life: number;
  maxLife: number;
}

export interface CursorSnakeHudData {
  survivalTimeSec: number;
  speedMultiplier: number;
  level: number;
  score: number;
  combo: number;
  orbs: number;
}

export interface CursorSnakeCallbacks {
  getTheme: () => ThemePalette;
  onHudUpdate: (hud: CursorSnakeHudData) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onComplete: (result: CursorSnakeResult) => void;
}

const BASE_SEGMENTS = 38;
const MAX_SEGMENTS = 100;
const SEGMENT_SPACING = 6.5;
const LEVEL_INTERVAL_SEC = 15;

export class CursorSnakeEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: CursorSnakeCallbacks;

  private width = 800;
  private height = 600;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastFrameTime = 0;
  private animTime = 0;
  private hudEmitAccum = 0;

  private phase: GamePhase = 'ready';
  private survivalSec = 0;
  private score = 0;
  private level = 1;
  private speedMultiplier = 1.0;
  private combo = 1;
  private comboTimer = 0;
  private maxCombo = 1;
  private orbsCollected = 0;
  private nearMisses = 0;

  private pointerX = 400;
  private pointerY = 300;
  private hasPointer = false;

  private headVx = 0;
  private headVy = 0;
  private headAngle = 0;
  private segments: Segment[] = [];
  private desiredLength = BASE_SEGMENTS;

  private orbs: Orb[] = [];
  private hazards: Hazard[] = [];
  private hazardSpawnTimer = 1.4;

  // Dynamic safe zone
  private safeCenterX = 400;
  private safeCenterY = 300;
  private safeRadius = 300;
  private zoneShield = 1; // 1 = safe, drains to 0 when outside zone

  private levelBannerTimer = 0;
  private screenShake = 0;

  private particles: Particle[] = [];
  private rings: PulseRing[] = [];
  private trail: TrailNode[] = [];

  constructor(canvas: HTMLCanvasElement, callbacks: CursorSnakeCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;

    this.resize();
    this.initSnake(this.width / 2, this.height / 2);
    this.bindEvents();
    this.startLoop();
    this.emitHud();
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public start(): void {
    AudioEngine.unlock();
    AudioEngine.playStart();
    this.survivalSec = 0;
    this.score = 0;
    this.level = 1;
    this.speedMultiplier = 1.0;
    this.combo = 1;
    this.comboTimer = 0;
    this.maxCombo = 1;
    this.orbsCollected = 0;
    this.nearMisses = 0;
    this.desiredLength = BASE_SEGMENTS;
    this.zoneShield = 1;
    this.levelBannerTimer = 0;
    this.screenShake = 0;
    this.orbs = [];
    this.hazards = [];
    this.particles = [];
    this.rings = [];
    this.trail = [];
    this.hazardSpawnTimer = 1.6;
    this.hudEmitAccum = 0;

    const startX = this.hasPointer ? this.pointerX : this.width / 2;
    const startY = this.hasPointer ? this.pointerY : this.getPlayableCenterY();
    this.initSnake(startX, startY);
    this.safeCenterX = this.width / 2;
    this.safeCenterY = this.getPlayableCenterY();
    this.safeRadius = this.getMaxSafeRadius();

    this.spawnOrb();
    this.spawnOrb();
    this.setPhase('playing');
    this.emitHud();
  }

  public restart(): void {
    this.start();
  }

  public pause(): void {
    if (this.phase !== 'playing') return;
    this.setPhase('paused');
    this.emitHud();
  }

  public resume(): void {
    if (this.phase !== 'paused') return;
    this.lastFrameTime = performance.now();
    this.setPhase('playing');
    this.emitHud();
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerdown', this.handlePointerMove);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private setPhase(phase: GamePhase): void {
    if (this.phase === phase) return;
    this.phase = phase;
    this.callbacks.onPhaseChange(phase);
  }

  private bindEvents(): void {
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.canvas.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    this.canvas.addEventListener('pointerdown', this.handlePointerMove, { passive: true });
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  private resize(): void {
    const size = resizeHiDPICanvas(this.canvas, this.ctx);
    this.width = size.width;
    this.height = size.height;
    this.safeCenterX = this.width / 2;
    this.safeCenterY = this.getPlayableCenterY();
    if (this.phase === 'ready') {
      this.safeRadius = this.getMaxSafeRadius();
    }
  }

  private getPlayableCenterY(): number {
    // Keep top safe-zone arc clear of top bar (48px) + HUD strip (~68px)
    const topInset = 122;
    const bottomInset = 24;
    return topInset + Math.max(100, this.height - topInset - bottomInset) / 2;
  }

  private getMaxSafeRadius(): number {
    const topInset = 122;
    const bottomInset = 24;
    const playableH = Math.max(200, this.height - topInset - bottomInset);
    const playableW = Math.max(240, this.width - 48);
    return Math.max(120, Math.min(playableW, playableH) * 0.46);
  }

  private initSnake(x: number, y: number): void {
    this.segments = [];
    this.headVx = 0;
    this.headVy = 0;
    for (let i = 0; i < BASE_SEGMENTS; i++) {
      this.segments.push({ x: x - i * SEGMENT_SPACING, y });
    }
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerX = e.clientX - rect.left;
    this.pointerY = e.clientY - rect.top;
    this.hasPointer = true;
  };

  private spawnOrb(): void {
    const head = this.segments[0];
    const maxR = Math.max(80, this.safeRadius - 42);
    let ox = this.safeCenterX;
    let oy = this.safeCenterY;
    for (let attempt = 0; attempt < 24; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * maxR;
      const cx = this.safeCenterX + Math.cos(ang) * r;
      const cy = this.safeCenterY + Math.sin(ang) * r;
      const clampedX = clamp(cx, 56, this.width - 56);
      const clampedY = clamp(cy, 134, this.height - 52);
      if (!head || dist(clampedX, clampedY, head.x, head.y) > 90) {
        ox = clampedX;
        oy = clampedY;
        break;
      }
    }
    this.orbs.push({
      x: ox,
      y: oy,
      radius: 10,
      phase: Math.random() * Math.PI * 2,
      life: 0,
    });
  }

  private spawnHazard(): void {
    const head = this.segments[0];
    const maxR = Math.max(90, this.safeRadius - 24);
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = Math.min(maxR, Math.min(this.width, this.height) * 0.48);

    // Spawn near safe zone perimeter aimed loosely across the arena toward player area
    let hx = this.safeCenterX + Math.cos(angle) * spawnDist;
    let hy = this.safeCenterY + Math.sin(angle) * spawnDist;
    hx = clamp(hx, 36, this.width - 36);
    hy = clamp(hy, 80, this.height - 36);

    const targetX = head
      ? head.x + (Math.random() - 0.5) * 140
      : this.safeCenterX;
    const targetY = head
      ? head.y + (Math.random() - 0.5) * 140
      : this.safeCenterY;
    const dirAngle = Math.atan2(targetY - hy, targetX - hx);
    const baseSpeed = 145 + (this.level - 1) * 34;
    const speed = baseSpeed * (0.85 + Math.random() * 0.35);

    this.hazards.push({
      x: hx,
      y: hy,
      vx: Math.cos(dirAngle) * speed,
      vy: Math.sin(dirAngle) * speed,
      radius: 12 + Math.min(this.level * 1.1, 8),
      telegraphLeft: Math.max(0.55, 0.9 - (this.level - 1) * 0.05),
      nearMissed: false,
      life: 0,
      maxLife: 7.5,
    });
  }

  private solveIKChain(targetX: number, targetY: number, dt: number, speedMult: number): void {
    const head = this.segments[0];
    if (!head) return;

    // Smooth, silky pursuit toward cursor with progressive inertia scaling
    const stiffness = clamp(10.5 * (0.92 + speedMult * 0.14), 9, 18);
    const maxSpeed = 520 + speedMult * 260;

    const dx = targetX - head.x;
    const dy = targetY - head.y;
    const d = Math.hypot(dx, dy);

    const desiredVx = d > 1 ? dx * stiffness : 0;
    const desiredVy = d > 1 ? dy * stiffness : 0;

    const blend = 1 - Math.exp(-(12.5 / Math.pow(speedMult, 0.18)) * dt);
    this.headVx += (desiredVx - this.headVx) * blend;
    this.headVy += (desiredVy - this.headVy) * blend;

    const vLen = Math.hypot(this.headVx, this.headVy);
    if (vLen > maxSpeed) {
      this.headVx = (this.headVx / vLen) * maxSpeed;
      this.headVy = (this.headVy / vLen) * maxSpeed;
    }

    head.x += this.headVx * dt;
    head.y += this.headVy * dt;

    if (vLen > 12) {
      this.headAngle = Math.atan2(this.headVy, this.headVx);
    }

    // Grow snake smoothly up to desiredLength
    while (this.segments.length < this.desiredLength && this.segments.length < MAX_SEGMENTS) {
      const tail = this.segments[this.segments.length - 1];
      this.segments.push({ x: tail.x, y: tail.y });
    }

    // Inverse-kinematics / follow-the-leader distance constraints
    for (let i = 1; i < this.segments.length; i++) {
      const prev = this.segments[i - 1];
      const curr = this.segments[i];
      const sx = curr.x - prev.x;
      const sy = curr.y - prev.y;
      const segDist = Math.hypot(sx, sy) || 0.0001;

      if (segDist > 0.0001) {
        const nx = sx / segDist;
        const ny = sy / segDist;
        curr.x = prev.x + nx * SEGMENT_SPACING;
        curr.y = prev.y + ny * SEGMENT_SPACING;

        // Subtle organic silk wave along mid/tail segments
        const tailFactor = i / this.segments.length;
        const waveAmp = clamp(vLen / 550, 0, 1) * tailFactor * 0.52;
        if (waveAmp > 0.01) {
          const wave = Math.sin(this.animTime * 9.5 - i * 0.34) * waveAmp;
          curr.x += -ny * wave;
          curr.y += nx * wave;
        }
      }
    }

    // Add head motion trail
    const theme = this.callbacks.getTheme();
    if (theme.cursorTrail && vLen > 25) {
      this.trail.push({ x: head.x, y: head.y, age: 0, maxAge: 0.24 });
      if (this.trail.length > 56) this.trail.shift();
    }
  }

  private triggerCrash(): void {
    const theme = this.callbacks.getTheme();
    const head = this.segments[0];
    if (head) {
      spawnBurst(
        this.particles,
        head.x,
        head.y,
        theme.dangerColor,
        28,
        90,
        360,
        0.55,
        2,
        5
      );
      this.rings.push({
        x: head.x,
        y: head.y,
        radius: 10,
        maxRadius: 96,
        life: 0,
        maxLife: 0.42,
        color: theme.dangerColor,
        lineWidth: 3,
      });
    }
    this.screenShake = 1;
    AudioEngine.playCrash();
    this.setPhase('ended');
    this.emitHud();

    this.callbacks.onComplete({
      mode: 'cursor-snake',
      score: Math.round(this.score),
      survivalTimeSec: Number(this.survivalSec.toFixed(1)),
      maxLevel: this.level,
      maxSpeedMultiplier: Number(this.speedMultiplier.toFixed(2)),
      orbsCollected: this.orbsCollected,
      maxCombo: this.maxCombo,
      nearMisses: this.nearMisses,
      isNewBest: false,
      timestamp: Date.now(),
    });
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate({
      survivalTimeSec: this.survivalSec,
      speedMultiplier: this.speedMultiplier,
      level: this.level,
      score: Math.round(this.score),
      combo: this.combo,
      orbs: this.orbsCollected,
    });
  }

  private startLoop(): void {
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.render(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    this.animTime += dt;
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 3.5);
    }
    if (this.levelBannerTimer > 0) {
      this.levelBannerTimer = Math.max(0, this.levelBannerTimer - dt);
    }

    // Idle hypnotic ready animation
    if (this.phase === 'ready') {
      const targetX = this.hasPointer
        ? this.pointerX
        : this.width / 2 + Math.sin(this.animTime * 1.1) * Math.min(200, this.width * 0.26);
      const targetY = this.hasPointer
        ? this.pointerY
        : this.height / 2 + Math.sin(this.animTime * 2.2) * Math.min(95, this.height * 0.16);
      this.solveIKChain(targetX, targetY, dt, 1.0);
      return;
    }

    if (this.phase !== 'playing') return;

    const theme = this.callbacks.getTheme();
    this.survivalSec += dt;

    // Continuous passive survival score
    this.score += dt * (12 + (this.level - 1) * 5);

    // Difficulty Level ramp every 15 seconds
    const nextLevel = Math.floor(this.survivalSec / LEVEL_INTERVAL_SEC) + 1;
    if (nextLevel > this.level) {
      this.level = nextLevel;
      this.levelBannerTimer = 1.8;
      AudioEngine.playLevelUp();
      this.rings.push({
        x: this.safeCenterX,
        y: this.safeCenterY,
        radius: 20,
        maxRadius: this.safeRadius,
        life: 0,
        maxLife: 0.6,
        color: theme.accent,
        lineWidth: 2,
      });
    }

    // Smooth speed multiplier (1.0x -> 1.25x -> 1.5x -> ...)
    this.speedMultiplier = 1 + (this.survivalSec / LEVEL_INTERVAL_SEC) * 0.25;

    // Dynamic gentle safe-zone contraction & organic drift
    const maxR = this.getMaxSafeRadius();
    const minR = Math.max(115, maxR * 0.56);
    const shrinkAmt = Math.min(this.survivalSec * 1.85, maxR - minR);
    this.safeRadius = maxR - shrinkAmt;
    const driftRange = Math.min(54, (this.level - 1) * 12);
    this.safeCenterX = this.width / 2 + Math.sin(this.survivalSec * 0.31) * driftRange;
    this.safeCenterY = this.getPlayableCenterY() + Math.cos(this.survivalSec * 0.23) * (driftRange * 0.4);

    // Combo decay timer
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    // Solve snake kinematics
    this.solveIKChain(this.pointerX, this.pointerY, dt, this.speedMultiplier);
    const head = this.segments[0];

    // Safe zone boundary shield drain
    const distFromCenter = dist(head.x, head.y, this.safeCenterX, this.safeCenterY);
    if (distFromCenter > this.safeRadius) {
      this.zoneShield = Math.max(0, this.zoneShield - dt * 0.52);
      if (this.zoneShield <= 0) {
        this.triggerCrash();
        return;
      }
    } else if (this.zoneShield < 1) {
      this.zoneShield = Math.min(1, this.zoneShield + dt * 0.65);
    }

    // Ensure enough orbs exist
    const targetOrbCount = Math.min(4, 2 + Math.floor((this.level - 1) / 2));
    if (this.orbs.length < targetOrbCount) {
      this.spawnOrb();
    }

    // Update & check orb pickups
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.life += dt;
      if (dist(head.x, head.y, orb.x, orb.y) <= orb.radius + 17) {
        this.orbsCollected += 1;
        this.score += 100 * this.combo;
        this.combo = Math.min(10, this.combo + 1);
        this.comboTimer = 5.5;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.desiredLength = Math.min(MAX_SEGMENTS, this.desiredLength + 3);

        AudioEngine.playOrbPickup(this.combo);
        spawnBurst(
          this.particles,
          orb.x,
          orb.y,
          theme.secondary,
          14,
          65,
          210,
          0.35,
          1.5,
          3.5
        );
        this.rings.push({
          x: orb.x,
          y: orb.y,
          radius: orb.radius,
          maxRadius: orb.radius * 3.8,
          life: 0,
          maxLife: 0.3,
          color: theme.secondary,
          lineWidth: 2,
        });
        this.orbs.splice(i, 1);
        this.emitHud();
      }
    }

    // Spawn moving hazard pulses progressively faster
    this.hazardSpawnTimer -= dt;
    if (this.hazardSpawnTimer <= 0) {
      this.spawnHazard();
      const maxInterval = Math.max(0.55, 2.0 - (this.level - 1) * 0.24);
      this.hazardSpawnTimer = maxInterval * (0.75 + Math.random() * 0.45);
    }

    // Update & check hazards
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life += dt;
      if (h.telegraphLeft > 0) {
        h.telegraphLeft -= dt;
        continue;
      }

      h.x += h.vx * dt;
      h.y += h.vy * dt;

      if (
        h.life > h.maxLife ||
        h.x < -60 ||
        h.x > this.width + 60 ||
        h.y < -60 ||
        h.y > this.height + 60
      ) {
        this.hazards.splice(i, 1);
        continue;
      }

      const dHead = dist(head.x, head.y, h.x, h.y);
      const hitRadius = h.radius * 0.85 + 7.5; // fair core hitbox
      if (dHead < hitRadius) {
        this.triggerCrash();
        return;
      }
      if (!h.nearMissed && dHead < hitRadius + 24) {
        h.nearMissed = true;
        this.nearMisses += 1;
        this.score += 50;
        this.rings.push({
          x: h.x,
          y: h.y,
          radius: h.radius,
          maxRadius: h.radius + 22,
          life: 0,
          maxLife: 0.22,
          color: theme.accent,
          lineWidth: 1.2,
        });
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.06) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private render(dt: number): void {
    const ctx = this.ctx;
    const theme = this.callbacks.getTheme();

    ctx.save();
    if (this.screenShake > 0) {
      const mag = this.screenShake * 9;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    drawArenaBackground(ctx, this.width, this.height, theme, this.animTime);

    // Dynamic safe-zone ring
    if (this.phase !== 'ready') {
      const outOfZone = this.zoneShield < 0.99;
      ctx.save();
      ctx.strokeStyle = outOfZone
        ? hexToRgba(theme.dangerColor, 0.75 + Math.sin(this.animTime * 16) * 0.2)
        : hexToRgba(theme.accent, 0.34);
      ctx.lineWidth = outOfZone ? 2.5 : 1.5;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(this.safeCenterX, this.safeCenterY, this.safeRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Motion trail behind snake head
    updateAndDrawTrail(ctx, this.trail, dt, theme, theme.primary);

    // Orbs
    for (const orb of this.orbs) {
      const pulse = 1 + Math.sin(this.animTime * 5 + orb.phase) * 0.16;
      const orbColor = theme.secondary === theme.primary ? theme.accent : theme.secondary;
      const blur = glowBlur(theme, 24);
      ctx.save();
      if (blur > 0) {
        ctx.shadowColor = orbColor;
        ctx.shadowBlur = blur;
      }
      // Outer subtle halo
      ctx.strokeStyle = hexToRgba(orbColor, 0.45);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius * 1.45 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      // Glowing core
      ctx.fillStyle = orbColor;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius * 0.72 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Hazards (telegraph ring -> active moving pulse orb)
    for (const h of this.hazards) {
      ctx.save();
      if (h.telegraphLeft > 0) {
        const prog = 1 - clamp(h.telegraphLeft / 0.9, 0, 1);
        ctx.strokeStyle = hexToRgba(theme.dangerColor, 0.35 + prog * 0.55);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius * (2.6 - prog * 1.4), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = hexToRgba(theme.dangerColor, 0.25 + prog * 0.4);
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const blur = glowBlur(theme, 22);
        if (blur > 0) {
          ctx.shadowColor = theme.dangerColor;
          ctx.shadowBlur = blur;
        }
        ctx.fillStyle = theme.dangerColor;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Particles & expanding rings
    updateAndDrawEffects(ctx, this.particles, this.rings, dt, theme);

    // Draw Silky Flexible IK Snake
    this.drawSnake(ctx, theme);

    // Level-up subtle banner
    if (this.levelBannerTimer > 0 && this.phase === 'playing') {
      const a = Math.min(1, this.levelBannerTimer / 0.5);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.fillStyle = hexToRgba(theme.accent, a * 0.9);
      ctx.fillText(`LEVEL ${this.level} // ${this.speedMultiplier.toFixed(2)}x`, this.width / 2, 118);
      ctx.restore();
    }

    // Subtle cursor leash line when playing so players always see exact pointer position
    if (this.phase === 'playing' && this.hasPointer && this.segments.length > 0) {
      const head = this.segments[0];
      ctx.save();
      ctx.strokeStyle = hexToRgba(theme.primary, 0.16);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(head.x, head.y);
      ctx.lineTo(this.pointerX, this.pointerY);
      ctx.stroke();
      ctx.fillStyle = hexToRgba(theme.accent, 0.85);
      ctx.beginPath();
      ctx.arc(this.pointerX, this.pointerY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawSnake(ctx: CanvasRenderingContext2D, theme: ThemePalette): void {
    const n = this.segments.length;
    if (n < 2) return;

    const head = this.segments[0];
    const blur = glowBlur(theme, 20);

    // Layered tapered body from tail to head for silky continuous appearance
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = n - 1; i >= 1; i--) {
      const p0 = this.segments[i];
      const p1 = this.segments[i - 1];
      const t = 1 - i / n; // 0 at tail -> 1 at head
      const radius = 1.8 + Math.pow(t, 0.72) * 9.8;

      if (blur > 0 && i % 2 === 0) {
        ctx.shadowColor = t > 0.6 ? theme.primary : theme.accent;
        ctx.shadowBlur = blur * (0.4 + t * 0.6);
      } else {
        ctx.shadowBlur = 0;
      }

      const alpha = 0.22 + t * 0.78;
      ctx.strokeStyle =
        theme.showGrid && t < 0.45
          ? hexToRgba(theme.accent, alpha)
          : hexToRgba(theme.primary, alpha);
      ctx.lineWidth = radius * 2;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // Crisp central spine highlight running along the snake
    ctx.shadowBlur = 0;
    ctx.strokeStyle = hexToRgba('#FFFFFF', theme.id === 'monochrome' ? 0.25 : 0.45);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(this.segments[0].x, this.segments[0].y);
    for (let i = 1; i < Math.floor(n * 0.78); i++) {
      ctx.lineTo(this.segments[i].x, this.segments[i].y);
    }
    ctx.stroke();

    // Shield drain arc around head if outside safe zone
    if (this.zoneShield < 0.99 && this.phase === 'playing') {
      ctx.strokeStyle = theme.dangerColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(
        head.x,
        head.y,
        22,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * this.zoneShield
      );
      ctx.stroke();
    }

    // Sleek Head Cap + Directional Eyes
    ctx.translate(head.x, head.y);
    ctx.rotate(this.headAngle);
    if (blur > 0) {
      ctx.shadowColor = theme.primary;
      ctx.shadowBlur = blur * 1.2;
    }
    ctx.fillStyle = theme.primary;
    ctx.beginPath();
    ctx.ellipse(1, 0, 13.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes facing velocity direction
    ctx.shadowBlur = 0;
    const eyeOffsets = [
      { x: 4.5, y: -4.8 },
      { x: 4.5, y: 4.8 },
    ];
    for (const eo of eyeOffsets) {
      ctx.fillStyle = theme.bg;
      ctx.beginPath();
      ctx.arc(eo.x, eo.y, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(eo.x + 1.0, eo.y, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
