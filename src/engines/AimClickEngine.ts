import { AudioEngine } from '../core/AudioEngine';
import {
  clamp,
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
import type {
  AimClickConfig,
  AimClickResult,
  ClickEvent,
  ClickRating,
  GamePhase,
  ShrinkSpeed,
  ThemePalette,
} from '../types/game';

const SPEED_ALIGN_SEC: Record<ShrinkSpeed, number> = {
  normal: 0.96,
  fast: 0.68,
  pro: 0.48,
};

const PERFECT_WINDOW_MS = 20;
const LATE_MISS_MS = 220;
const BAR_RANGE_MS = 220;
const INTER_RING_GAP_SEC = 0.22;

export interface AimClickHudData {
  primaryLabel: string; // e.g. "ROUND" or "TIME"
  primaryValue: string; // e.g. "04 / 20" or "24.3s"
  accuracyPct: number;
  streak: number;
  lastDeltaText: string;
  lastRating: ClickRating | null;
}

export interface AimClickCallbacks {
  getTheme: () => ThemePalette;
  onHudUpdate: (hud: AimClickHudData) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onComplete: (result: AimClickResult) => void;
}

interface FeedbackPopup {
  text: string;
  subText: string;
  color: string;
  life: number;
  maxLife: number;
}

export class AimClickEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: AimClickCallbacks;
  private config: AimClickConfig;

  private width = 800;
  private height = 600;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastFrameTime = 0;
  private animTime = 0;
  private hudEmitAccum = 0;

  private phase: GamePhase = 'ready';
  private totalElapsedSec = 0;

  // Ring timeline (analytical sub-ms accuracy)
  private ringActive = false;
  private ringElapsedSec = 0;
  private ringGapSec = 0;
  private ringStartPerf = 0;
  private alignDurationSec = SPEED_ALIGN_SEC.normal;

  private clicks: ClickEvent[] = [];
  private perfectCount = 0;
  private earlyCount = 0;
  private lateCount = 0;
  private missCount = 0;
  private currentStreak = 0;
  private bestStreak = 0;

  private lastDeltaText = '—';
  private lastRating: ClickRating | null = null;
  private pulseFlash = 0;
  private pulseColor = '#FFFFFF';
  private popup: FeedbackPopup | null = null;

  private particles: Particle[] = [];
  private rings: PulseRing[] = [];
  private trail: TrailNode[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    config: AimClickConfig,
    callbacks: AimClickCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.config = { ...config };
    this.alignDurationSec = SPEED_ALIGN_SEC[config.speed];
    this.callbacks = callbacks;

    this.resize();
    this.bindEvents();
    this.startLoop();
    this.emitHud();
  }

  public setConfig(config: AimClickConfig): void {
    this.config = { ...config };
    this.alignDurationSec = SPEED_ALIGN_SEC[config.speed];
    this.emitHud();
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public start(): void {
    AudioEngine.unlock();
    AudioEngine.playStart();
    this.totalElapsedSec = 0;
    this.clicks = [];
    this.perfectCount = 0;
    this.earlyCount = 0;
    this.lateCount = 0;
    this.missCount = 0;
    this.currentStreak = 0;
    this.bestStreak = 0;
    this.lastDeltaText = '—';
    this.lastRating = null;
    this.popup = null;
    this.pulseFlash = 0;
    this.particles = [];
    this.rings = [];
    this.trail = [];
    this.hudEmitAccum = 0;

    this.setPhase('playing');
    this.spawnRing();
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
    const now = performance.now();
    this.lastFrameTime = now;
    // Re-anchor ringStartPerf so paused time does not affect analytical delta
    if (this.ringActive) {
      this.ringStartPerf = now - this.ringElapsedSec * 1000;
    }
    this.setPhase('playing');
    this.emitHud();
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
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
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  private resize(): void {
    const size = resizeHiDPICanvas(this.canvas, this.ctx);
    this.width = size.width;
    this.height = size.height;
  }

  private getGeometry() {
    const minDim = Math.min(this.width, this.height);
    const centerX = this.width / 2;
    const centerY = clamp(this.height * 0.45, 160, this.height - 150);
    const targetR = clamp(minDim * 0.088, 38, 66);
    const spawnR = clamp(minDim * 0.3, targetR + 90, 210);
    return { centerX, centerY, targetR, spawnR };
  }

  private spawnRing(): void {
    this.alignDurationSec = SPEED_ALIGN_SEC[this.config.speed];
    this.ringActive = true;
    this.ringElapsedSec = 0;
    this.ringStartPerf = performance.now();
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const theme = this.callbacks.getTheme();
    if (!theme.cursorTrail) return;
    const rect = this.canvas.getBoundingClientRect();
    this.trail.push({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      age: 0,
      maxAge: 0.14,
    });
    if (this.trail.length > 36) this.trail.shift();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return; // Left-click only
    if (this.phase !== 'playing' || !this.ringActive) return;

    // Sub-millisecond analytical delta from ring start
    const now = performance.now();
    const elapsedSec = Math.max(0, (now - this.ringStartPerf) / 1000);

    // Ignore ultra-early accidental bounce clicks immediately after spawn
    if (elapsedSec < 0.11) return;

    const deltaMs = (elapsedSec - this.alignDurationSec) * 1000;
    this.recordAttempt(deltaMs, false);
  };

  private recordAttempt(rawDeltaMs: number, isTimeoutMiss: boolean): void {
    const theme = this.callbacks.getTheme();
    const { centerX, centerY, targetR } = this.getGeometry();
    const deltaMs = Math.round(rawDeltaMs);
    let rating: ClickRating;

    if (isTimeoutMiss) {
      rating = 'miss';
      this.missCount += 1;
      this.currentStreak = 0;
      AudioEngine.playLate();
      this.popup = {
        text: `MISS`,
        subText: `+${Math.round(LATE_MISS_MS)}ms (Late)`,
        color: theme.lateColor,
        life: 0,
        maxLife: 0.72,
      };
      this.lastDeltaText = `MISS`;
      this.pulseColor = theme.lateColor;
      this.pulseFlash = 0.75;
    } else if (Math.abs(deltaMs) <= PERFECT_WINDOW_MS) {
      rating = 'perfect';
      this.perfectCount += 1;
      this.currentStreak += 1;
      if (this.currentStreak > this.bestStreak) this.bestStreak = this.currentStreak;
      AudioEngine.playPerfect(this.currentStreak);

      const labelDelta = deltaMs === 0 ? '0ms' : `${deltaMs > 0 ? '+' : ''}${deltaMs}ms`;
      this.popup = {
        text: `PERFECT! (0ms)`,
        subText: deltaMs === 0 ? 'EXACT FRAME' : `Actual ${labelDelta}`,
        color: theme.perfectColor,
        life: 0,
        maxLife: 0.78,
      };
      this.lastDeltaText = `0ms`;
      this.pulseColor = theme.perfectColor;
      this.pulseFlash = 1;

      spawnBurst(
        this.particles,
        centerX,
        centerY,
        theme.perfectColor,
        18,
        80,
        260,
        0.4,
        1.8,
        4.0
      );
      this.rings.push({
        x: centerX,
        y: centerY,
        radius: targetR,
        maxRadius: targetR * 2.1,
        life: 0,
        maxLife: 0.36,
        color: theme.perfectColor,
        lineWidth: 2.5,
      });
    } else if (deltaMs < -PERFECT_WINDOW_MS) {
      rating = 'early';
      this.earlyCount += 1;
      this.currentStreak = 0;
      AudioEngine.playEarly();

      const text = `${deltaMs} ms (Early)`;
      this.popup = {
        text,
        subText: this.currentStreak > 0 ? '' : 'CLICK SLIGHTLY LATER',
        color: theme.earlyColor,
        life: 0,
        maxLife: 0.72,
      };
      this.lastDeltaText = `${deltaMs}ms`;
      this.pulseColor = theme.earlyColor;
      this.pulseFlash = 0.65;

      this.rings.push({
        x: centerX,
        y: centerY,
        radius: targetR,
        maxRadius: targetR * 1.45,
        life: 0,
        maxLife: 0.25,
        color: theme.earlyColor,
        lineWidth: 1.5,
      });
    } else {
      rating = 'late';
      this.lateCount += 1;
      this.currentStreak = 0;
      AudioEngine.playLate();

      const text = `+${deltaMs} ms (Late)`;
      this.popup = {
        text,
        subText: 'CLICK SLIGHTLY EARLIER',
        color: theme.lateColor,
        life: 0,
        maxLife: 0.72,
      };
      this.lastDeltaText = `+${deltaMs}ms`;
      this.pulseColor = theme.lateColor;
      this.pulseFlash = 0.65;

      this.rings.push({
        x: centerX,
        y: centerY,
        radius: targetR,
        maxRadius: targetR * 1.45,
        life: 0,
        maxLife: 0.25,
        color: theme.lateColor,
        lineWidth: 1.5,
      });
    }

    this.lastRating = rating;
    this.clicks.push({
      deltaMs: isTimeoutMiss ? LATE_MISS_MS : deltaMs,
      rating,
      timestamp: Date.now(),
    });

    this.ringActive = false;
    this.ringGapSec = INTER_RING_GAP_SEC;
    this.emitHud();

    // Check end condition for Rounds mode
    if (this.config.endMode === 'rounds' && this.clicks.length >= this.config.rounds) {
      this.finishSession();
    }
  }

  private computeAccuracy(): number {
    if (this.clicks.length === 0) return 100;
    let sum = 0;
    for (const c of this.clicks) {
      if (c.rating === 'perfect') {
        sum += 100;
      } else if (c.rating === 'miss') {
        sum += 0;
      } else {
        const abs = Math.abs(c.deltaMs);
        if (abs <= 50) sum += 82;
        else if (abs <= 90) sum += 62;
        else if (abs <= 140) sum += 40;
        else sum += 20;
      }
    }
    return Number((sum / this.clicks.length).toFixed(1));
  }

  private emitHud(): void {
    const isRounds = this.config.endMode === 'rounds';
    const primaryLabel = isRounds ? 'ROUND' : 'TIME';
    const primaryValue = isRounds
      ? `${String(Math.min(this.clicks.length + (this.phase === 'playing' ? 1 : 0), this.config.rounds)).padStart(2, '0')} / ${this.config.rounds}`
      : `${Math.max(0, this.config.duration - this.totalElapsedSec).toFixed(1)}s`;

    this.callbacks.onHudUpdate({
      primaryLabel,
      primaryValue,
      accuracyPct: this.computeAccuracy(),
      streak: this.currentStreak,
      lastDeltaText: this.lastDeltaText,
      lastRating: this.lastRating,
    });
  }

  private finishSession(): void {
    this.setPhase('ended');
    this.ringActive = false;
    AudioEngine.playFinish();

    const nonMiss = this.clicks.filter((c) => c.rating !== 'miss');
    const avgOffsetMs =
      nonMiss.length > 0
        ? Math.round(nonMiss.reduce((a, b) => a + b.deltaMs, 0) / nonMiss.length)
        : 0;
    const avgAbsOffsetMs =
      nonMiss.length > 0
        ? Math.round(nonMiss.reduce((a, b) => a + Math.abs(b.deltaMs), 0) / nonMiss.length)
        : 0;

    const earlyLateTotal = this.earlyCount + this.lateCount + this.missCount;
    const earlyBiasPct =
      earlyLateTotal > 0 ? Math.round((this.earlyCount / earlyLateTotal) * 100) : 0;
    const lateBiasPct = earlyLateTotal > 0 ? 100 - earlyBiasPct : 0;

    this.emitHud();
    this.callbacks.onComplete({
      mode: 'aim-click',
      endMode: this.config.endMode,
      targetCount: this.config.endMode === 'rounds' ? this.config.rounds : this.config.duration,
      speed: this.config.speed,
      totalClicks: this.clicks.length,
      perfectCount: this.perfectCount,
      earlyCount: this.earlyCount,
      lateCount: this.lateCount,
      missCount: this.missCount,
      avgOffsetMs,
      avgAbsOffsetMs,
      earlyBiasPct,
      lateBiasPct,
      bestStreak: this.bestStreak,
      accuracyPct: this.computeAccuracy(),
      isNewBest: false,
      clicks: this.clicks,
      timestamp: Date.now(),
    });
  }

  private startLoop(): void {
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt, now);
      this.render(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number, now: number): void {
    this.animTime += dt;
    if (this.pulseFlash > 0) {
      this.pulseFlash = Math.max(0, this.pulseFlash - dt * 3.2);
    }
    if (this.popup) {
      this.popup.life += dt;
      if (this.popup.life >= this.popup.maxLife) {
        this.popup = null;
      }
    }

    if (this.phase !== 'playing') return;

    this.totalElapsedSec += dt;
    if (this.config.endMode === 'timer' && this.totalElapsedSec >= this.config.duration) {
      this.totalElapsedSec = this.config.duration;
      this.finishSession();
      return;
    }

    if (this.ringActive) {
      this.ringElapsedSec = Math.max(0, (now - this.ringStartPerf) / 1000);
      const deltaMs = (this.ringElapsedSec - this.alignDurationSec) * 1000;
      if (deltaMs > LATE_MISS_MS) {
        this.recordAttempt(deltaMs, true);
      }
    } else if (this.ringGapSec > 0) {
      this.ringGapSec -= dt;
      if (this.ringGapSec <= 0) {
        this.spawnRing();
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private render(dt: number): void {
    const ctx = this.ctx;
    const theme = this.callbacks.getTheme();
    const { centerX, centerY, targetR, spawnR } = this.getGeometry();

    drawArenaBackground(ctx, this.width, this.height, theme, this.animTime);
    updateAndDrawTrail(ctx, this.trail, dt, theme, theme.accent);
    updateAndDrawEffects(ctx, this.particles, this.rings, dt, theme);

    // Subtle crosshair guides centered on target
    ctx.save();
    ctx.strokeStyle = hexToRgba(theme.border, 0.7);
    ctx.lineWidth = 1;
    const guideSpan = spawnR + 24;
    ctx.beginPath();
    ctx.moveTo(centerX - guideSpan, centerY);
    ctx.lineTo(centerX - targetR - 14, centerY);
    ctx.moveTo(centerX + targetR + 14, centerY);
    ctx.lineTo(centerX + guideSpan, centerY);
    ctx.moveTo(centerX, centerY - guideSpan);
    ctx.lineTo(centerX, centerY - targetR - 14);
    ctx.moveTo(centerX, centerY + targetR + 14);
    ctx.lineTo(centerX, centerY + guideSpan);
    ctx.stroke();
    ctx.restore();

    // Inner precision fill flash on hit
    if (this.pulseFlash > 0) {
      ctx.save();
      ctx.fillStyle = hexToRgba(this.pulseColor, this.pulseFlash * 0.22);
      ctx.beginPath();
      ctx.arc(centerX, centerY, targetR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Fixed Target Ring (distinct high-contrast accent color)
    const accentBlur = glowBlur(theme, 20);
    ctx.save();
    if (accentBlur > 0) {
      ctx.shadowColor = this.pulseFlash > 0.25 ? this.pulseColor : theme.accent;
      ctx.shadowBlur = accentBlur;
    }
    ctx.strokeStyle = this.pulseFlash > 0.35 ? this.pulseColor : theme.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centerX, centerY, targetR, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle dashed alignment helper ring inside
    ctx.shadowBlur = 0;
    ctx.strokeStyle = hexToRgba(theme.accent, 0.28);
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(centerX, centerY, targetR - 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center micro pin
    ctx.fillStyle = theme.primary;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Shrinking Outer Circle
    if (this.ringActive && (this.phase === 'playing' || this.phase === 'paused')) {
      const progress = this.ringElapsedSec / this.alignDurationSec; // 1.0 = PERFECT ALIGNMENT
      const currentR = spawnR + (targetR - spawnR) * progress;
      if (currentR > 2) {
        const proximity = clamp(1 - Math.abs(1 - progress) * 2.5, 0, 1);
        const outerBlur = glowBlur(theme, 18 * (0.4 + proximity * 0.6));
        ctx.save();
        if (outerBlur > 0) {
          ctx.shadowColor = proximity > 0.85 ? theme.perfectColor : theme.primary;
          ctx.shadowBlur = outerBlur;
        }
        ctx.strokeStyle =
          progress > 1.08
            ? hexToRgba(theme.lateColor, 0.85)
            : proximity > 0.86
              ? theme.perfectColor
              : hexToRgba(theme.primary, clamp(progress * 1.4, 0.25, 1));
        ctx.lineWidth = 2.5 + proximity * 1.5;
        ctx.beginPath();
        ctx.arc(centerX, centerY, currentR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (this.phase === 'ready') {
      // Gentle preview shrinking animation on ready screen
      const previewProgress = (this.animTime * 0.72) % 1.08;
      const currentR = spawnR + (targetR - spawnR) * previewProgress;
      if (currentR > 4) {
        ctx.save();
        ctx.strokeStyle = hexToRgba(theme.primary, Math.max(0.1, (1 - Math.abs(1 - previewProgress)) * 0.7));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(centerX, centerY, currentR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Floating Timing Delta Feedback Popup
    if (this.popup) {
      const p = this.popup.life / this.popup.maxLife;
      const alpha = p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
      const lift = (1 - Math.pow(1 - Math.min(p * 3, 1), 3)) * 12;
      ctx.save();
      ctx.textAlign = 'center';
      const blur = glowBlur(theme, 16);
      if (blur > 0) {
        ctx.shadowColor = this.popup.color;
        ctx.shadowBlur = blur;
      }
      ctx.fillStyle = hexToRgba(this.popup.color, alpha);
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillText(this.popup.text, centerX, centerY - targetR - 30 - lift);
      if (this.popup.subText) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = hexToRgba(theme.textMuted, alpha * 0.9);
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillText(this.popup.subText, centerX, centerY - targetR - 14 - lift);
      }
      ctx.restore();
    }

    // Sleek osu!-style horizontal timing error bar at bottom
    this.drawTimingBar(ctx, theme);
  }

  private drawTimingBar(ctx: CanvasRenderingContext2D, theme: ThemePalette): void {
    const barWidth = clamp(this.width * 0.54, 260, 520);
    const barX = (this.width - barWidth) / 2;
    const barY = this.height - 58;
    const halfW = barWidth / 2;
    const midX = barX + halfW;

    ctx.save();

    // Subtle track container
    ctx.fillStyle = hexToRgba(theme.surfaceElevated, 0.9);
    ctx.fillRect(barX, barY - 12, barWidth, 24);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(barX + 0.5, barY - 12.5, barWidth - 1, 24);

    // Early zone tint (left) & Late zone tint (right)
    ctx.fillStyle = hexToRgba(theme.earlyColor, 0.14);
    ctx.fillRect(barX + 1, barY - 3, halfW - 1, 6);
    ctx.fillStyle = hexToRgba(theme.lateColor, 0.14);
    ctx.fillRect(midX, barY - 3, halfW - 1, 6);

    // Perfect ±20ms zone band
    const perfHalfW = (PERFECT_WINDOW_MS / BAR_RANGE_MS) * halfW;
    ctx.fillStyle = hexToRgba(theme.perfectColor, 0.45);
    ctx.fillRect(midX - perfHalfW, barY - 5, perfHalfW * 2, 10);

    // Scale tick marks
    ctx.fillStyle = hexToRgba(theme.textMuted, 0.45);
    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const ms of [-150, -100, -50, 50, 100, 150]) {
      const tx = midX + (ms / BAR_RANGE_MS) * halfW;
      ctx.fillRect(tx - 0.5, barY - 7, 1, 14);
    }

    // Labels
    ctx.fillStyle = hexToRgba(theme.earlyColor, 0.78);
    ctx.textAlign = 'left';
    ctx.fillText('EARLY', barX, barY - 18);
    ctx.fillStyle = hexToRgba(theme.lateColor, 0.78);
    ctx.textAlign = 'right';
    ctx.fillText('LATE', barX + barWidth, barY - 18);
    ctx.fillStyle = hexToRgba(theme.textMuted, 0.7);
    ctx.textAlign = 'center';
    ctx.fillText('0ms', midX, barY - 18);

    // Recent click markers (last 32)
    const recent = this.clicks.slice(-32);
    for (let i = 0; i < recent.length; i++) {
      const c = recent[i];
      const clampedMs = clamp(c.deltaMs, -BAR_RANGE_MS, BAR_RANGE_MS);
      const mx = midX + (clampedMs / BAR_RANGE_MS) * halfW;
      const ageFactor = (i + 1) / recent.length;
      const col =
        c.rating === 'perfect'
          ? theme.perfectColor
          : c.rating === 'early'
            ? theme.earlyColor
            : theme.lateColor;
      const isLatest = i === recent.length - 1;
      ctx.fillStyle = hexToRgba(col, 0.25 + ageFactor * 0.75);
      const w = isLatest ? 3 : 2;
      const h = isLatest ? 22 : 14;
      ctx.fillRect(mx - w / 2, barY - h / 2, w, h);
    }

    // Rolling average offset caret above bar
    const nonMiss = recent.filter((c) => c.rating !== 'miss');
    if (nonMiss.length >= 2) {
      const avg = nonMiss.reduce((a, b) => a + b.deltaMs, 0) / nonMiss.length;
      const ax = midX + (clamp(avg, -BAR_RANGE_MS, BAR_RANGE_MS) / BAR_RANGE_MS) * halfW;
      ctx.fillStyle = theme.text;
      ctx.beginPath();
      ctx.moveTo(ax, barY + 13);
      ctx.lineTo(ax - 5, barY + 20);
      ctx.lineTo(ax + 5, barY + 20);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp center 0ms line
    ctx.fillStyle = theme.text;
    ctx.fillRect(midX - 1, barY - 14, 2, 28);

    ctx.restore();
  }
}
