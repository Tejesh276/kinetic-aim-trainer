import { AudioEngine } from '../core/AudioEngine';
import {
  clamp,
  dist,
  drawArenaBackground,
  glowBlur,
  hexToRgba,
  resizeHiDPICanvas,
  segmentIntersectsCircle,
  spawnBurst,
  updateAndDrawEffects,
  updateAndDrawTrail,
  type Particle,
  type PulseRing,
  type TrailNode,
} from '../core/canvasUtils';
import type {
  AimPracticeConfig,
  AimPracticeResult,
  DotSize,
  GamePhase,
  ThemePalette,
} from '../types/game';

const DOT_RADIUS: Record<DotSize, number> = {
  small: 14,
  medium: 24,
  large: 36,
};

export interface AimPracticeHudData {
  timeLeftSec: number;
  score: number;
  hps: number;
}

export interface AimPracticeCallbacks {
  getTheme: () => ThemePalette;
  onHudUpdate: (hud: AimPracticeHudData) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onComplete: (result: AimPracticeResult) => void;
}

interface FloatingTag {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
}

export class AimPracticeEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: AimPracticeCallbacks;
  private config: AimPracticeConfig;

  private width = 800;
  private height = 600;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastFrameTime = 0;
  private animTime = 0;
  private hudEmitAccum = 0;

  private phase: GamePhase = 'ready';
  private elapsedSec = 0;
  private score = 0;
  private lastHitElapsed = 0;
  private splits: number[] = [];

  private targetX = 400;
  private targetY = 300;
  private targetPop = 1; // 0..1 spawn scale animation
  private radius = DOT_RADIUS.medium;

  private pointerX = -1000;
  private pointerY = -1000;
  private hasPointer = false;

  private particles: Particle[] = [];
  private rings: PulseRing[] = [];
  private trail: TrailNode[] = [];
  private tags: FloatingTag[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    config: AimPracticeConfig,
    callbacks: AimPracticeCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.config = { ...config };
    this.radius = DOT_RADIUS[config.dotSize];
    this.callbacks = callbacks;

    this.resize();
    this.spawnTarget(true);
    this.bindEvents();
    this.startLoop();
    this.emitHud();
  }

  public setConfig(config: AimPracticeConfig): void {
    this.config = { ...config };
    this.radius = DOT_RADIUS[config.dotSize];
    if (this.phase === 'ready') {
      this.spawnTarget(true);
      this.emitHud();
    }
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public start(): void {
    AudioEngine.unlock();
    AudioEngine.playStart();
    this.resetRunState();
    this.setPhase('playing');
    // Immediately check if pointer already rests on the dot? Spawn safely away from pointer.
    this.spawnTarget(false);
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
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private setPhase(phase: GamePhase): void {
    if (this.phase === phase) return;
    this.phase = phase;
    this.callbacks.onPhaseChange(phase);
  }

  private resetRunState(): void {
    this.elapsedSec = 0;
    this.score = 0;
    this.lastHitElapsed = 0;
    this.splits = [];
    this.particles = [];
    this.rings = [];
    this.tags = [];
    this.trail = [];
    this.hudEmitAccum = 0;
  }

  private bindEvents(): void {
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.canvas.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    this.canvas.addEventListener('pointerdown', this.handlePointerMove, { passive: true });
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  private resize(): void {
    const size = resizeHiDPICanvas(this.canvas, this.ctx);
    this.width = size.width;
    this.height = size.height;
    const { minX, maxX, minY, maxY } = this.getSpawnBounds();
    this.targetX = clamp(this.targetX, minX, maxX);
    this.targetY = clamp(this.targetY, minY, maxY);
  }

  private getSpawnBounds() {
    const sidePad = Math.max(48, this.radius + 28);
    const topPad = Math.max(128, this.radius + 96);
    const bottomPad = Math.max(56, this.radius + 32);
    return {
      minX: Math.min(sidePad, this.width / 2),
      maxX: Math.max(this.width - sidePad, this.width / 2),
      minY: Math.min(topPad, this.height / 2),
      maxY: Math.max(this.height - bottomPad, this.height / 2),
    };
  }

  private spawnTarget(center = false): void {
    if (center) {
      this.targetX = this.width / 2;
      this.targetY = this.height / 2;
      this.targetPop = 1;
      return;
    }

    const { minX, maxX, minY, maxY } = this.getSpawnBounds();
    const minJump = Math.min(180, Math.min(this.width, this.height) * 0.24);
    const pointerClearance = this.radius + 64;

    let bestX = (minX + maxX) / 2;
    let bestY = (minY + maxY) / 2;

    for (let attempt = 0; attempt < 28; attempt++) {
      const cx = minX + Math.random() * Math.max(1, maxX - minX);
      const cy = minY + Math.random() * Math.max(1, maxY - minY);
      const farFromPrev = dist(cx, cy, this.targetX, this.targetY) >= minJump;
      const farFromCursor =
        !this.hasPointer || dist(cx, cy, this.pointerX, this.pointerY) >= pointerClearance;
      if (farFromPrev && farFromCursor) {
        bestX = cx;
        bestY = cy;
        break;
      }
      bestX = cx;
      bestY = cy;
    }

    this.targetX = bestX;
    this.targetY = bestY;
    this.targetPop = 0.25;
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerLeave = (): void => {
    this.hasPointer = false;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    const list = events.length > 0 ? events : [e];

    for (let i = 0; i < list.length; i++) {
      const ev = list[i];
      const nx = ev.clientX - rect.left;
      const ny = ev.clientY - rect.top;

      if (this.hasPointer && this.phase === 'playing') {
        if (
          segmentIntersectsCircle(
            this.pointerX,
            this.pointerY,
            nx,
            ny,
            this.targetX,
            this.targetY,
            this.radius
          )
        ) {
          this.registerHit();
        }
      } else if (!this.hasPointer && this.phase === 'playing') {
        if (dist(nx, ny, this.targetX, this.targetY) <= this.radius) {
          this.registerHit();
        }
      }

      this.pointerX = nx;
      this.pointerY = ny;
      this.hasPointer = true;

      const theme = this.callbacks.getTheme();
      if (theme.cursorTrail) {
        this.trail.push({ x: nx, y: ny, age: 0, maxAge: 0.14 });
        if (this.trail.length > 44) this.trail.shift();
      }
    }
  };

  private registerHit(): void {
    const theme = this.callbacks.getTheme();
    const splitMs = Math.max(1, (this.elapsedSec - this.lastHitElapsed) * 1000);
    this.lastHitElapsed = this.elapsedSec;
    if (this.score > 0 || splitMs > 20) {
      this.splits.push(splitMs);
    }
    this.score += 1;

    AudioEngine.playHit(this.score);

    spawnBurst(
      this.particles,
      this.targetX,
      this.targetY,
      theme.primary,
      10,
      70,
      230,
      0.28,
      1.6,
      3.4
    );
    this.rings.push({
      x: this.targetX,
      y: this.targetY,
      radius: this.radius * 0.9,
      maxRadius: this.radius * 2.5,
      life: 0,
      maxLife: 0.24,
      color: theme.accent,
      lineWidth: 2,
    });
    this.tags.push({
      x: this.targetX,
      y: this.targetY - this.radius - 8,
      vy: -42,
      life: 0,
      maxLife: 0.34,
      text: `${Math.round(splitMs)}ms`,
    });

    this.spawnTarget(false);
    this.emitHud();
  }

  private emitHud(): void {
    const timeLeft = Math.max(0, this.config.duration - this.elapsedSec);
    const hps = this.elapsedSec > 0.25 ? this.score / this.elapsedSec : 0;
    this.callbacks.onHudUpdate({
      timeLeftSec: timeLeft,
      score: this.score,
      hps,
    });
  }

  private finishSession(): void {
    this.setPhase('ended');
    AudioEngine.playFinish();
    const avgHps = this.config.duration > 0 ? this.score / this.config.duration : 0;
    const validSplits = this.splits.length > 0 ? this.splits : [];
    const avgTimeMs =
      validSplits.length > 0
        ? validSplits.reduce((a, b) => a + b, 0) / validSplits.length
        : 0;
    const bestTimeMs = validSplits.length > 0 ? Math.min(...validSplits) : 0;

    this.emitHud();
    this.callbacks.onComplete({
      mode: 'aim-practice',
      score: this.score,
      duration: this.config.duration,
      dotSize: this.config.dotSize,
      avgHps: Number(avgHps.toFixed(2)),
      avgTimeMs: Math.round(avgTimeMs),
      bestTimeMs: Math.round(bestTimeMs),
      isNewBest: false, // Filled by StorageService in view
      splits: validSplits.slice(-60),
      timestamp: Date.now(),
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
    if (this.targetPop < 1) {
      this.targetPop = Math.min(1, this.targetPop + dt * 11);
    }

    if (this.phase === 'playing') {
      this.elapsedSec += dt;
      if (this.elapsedSec >= this.config.duration) {
        this.elapsedSec = this.config.duration;
        this.finishSession();
        return;
      }
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.05) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
    }

    for (let i = this.tags.length - 1; i >= 0; i--) {
      const tag = this.tags[i];
      tag.life += dt;
      tag.y += tag.vy * dt;
      if (tag.life >= tag.maxLife) {
        this.tags.splice(i, 1);
      }
    }
  }

  private render(dt: number): void {
    const ctx = this.ctx;
    const theme = this.callbacks.getTheme();

    drawArenaBackground(ctx, this.width, this.height, theme, this.animTime);

    // Subtle cursor trail
    updateAndDrawTrail(ctx, this.trail, dt, theme, theme.primary);

    // Particles & expanding rings
    updateAndDrawEffects(ctx, this.particles, this.rings, dt, theme);

    // Draw active target dot
    if (this.phase === 'ready' || this.phase === 'playing' || this.phase === 'paused') {
      const easedPop = 1 - Math.pow(1 - this.targetPop, 3);
      const breath = this.phase === 'ready' ? 1 + Math.sin(this.animTime * 3.6) * 0.05 : 1;
      const drawR = this.radius * easedPop * breath;
      const blur = glowBlur(theme, 26);

      ctx.save();
      if (blur > 0) {
        ctx.shadowColor = theme.primary;
        ctx.shadowBlur = blur;
      }
      ctx.fillStyle = theme.primary;
      ctx.beginPath();
      ctx.arc(this.targetX, this.targetY, drawR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp micro center precision pin
      ctx.shadowBlur = 0;
      ctx.fillStyle = theme.bg;
      ctx.beginPath();
      ctx.arc(this.targetX, this.targetY, Math.max(2, drawR * 0.14), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtle crosshair halo in ready state
      if (this.phase === 'ready') {
        ctx.save();
        ctx.strokeStyle = hexToRgba(theme.accent, 0.5);
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(this.targetX, this.targetY, this.radius + 14, this.animTime * 0.6, this.animTime * 0.6 + Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Floating ms pop tags
    if (this.tags.length > 0) {
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (const tag of this.tags) {
        const a = 1 - tag.life / tag.maxLife;
        ctx.fillStyle = hexToRgba(theme.textMuted, a * 0.85);
        ctx.fillText(tag.text, tag.x, tag.y);
      }
      ctx.restore();
    }

    // Minimalist live progress hairline at very top edge during gameplay
    if (this.phase === 'playing' || this.phase === 'paused') {
      const progress = clamp(this.elapsedSec / Math.max(1, this.config.duration), 0, 1);
      ctx.fillStyle = hexToRgba(theme.accent, 0.85);
      ctx.fillRect(0, 0, this.width * (1 - progress), 2);
    }
  }
}
