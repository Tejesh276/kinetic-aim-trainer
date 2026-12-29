import React, { useEffect, useRef } from 'react';
import {
  drawArenaBackground,
  glowBlur,
  hexToRgba,
  resizeHiDPICanvas,
} from '../core/canvasUtils';
import type { ThemePalette } from '../types/game';

interface ModePreviewCanvasProps {
  variant: 'aim-practice' | 'aim-click' | 'cursor-snake';
  themeRef: React.MutableRefObject<ThemePalette>;
  hovered: boolean;
}

export const ModePreviewCanvas: React.FC<ModePreviewCanvasProps> = ({
  variant,
  themeRef,
  hovered,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoveredRef = useRef(hovered);
  hoveredRef.current = hovered;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let width = 320;
    let height = 160;
    const resize = () => {
      const sz = resizeHiDPICanvas(canvas, ctx);
      width = sz.width;
      height = sz.height;
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // State for aim-practice mini sim
    const targets = [
      { x: 0.28, y: 0.36 },
      { x: 0.72, y: 0.62 },
      { x: 0.56, y: 0.28 },
      { x: 0.34, y: 0.7 },
      { x: 0.76, y: 0.34 },
    ];
    let targetIdx = 0;
    let simTimer = 0;
    let burstLife = 1;
    let burstX = 0;
    let burstY = 0;
    let cursorX = width * 0.5;
    let cursorY = height * 0.5;

    // State for cursor-snake mini sim
    const snakeCount = 24;
    const segs = Array.from({ length: snakeCount }, (_, i) => ({
      x: width / 2 - i * 4.5,
      y: height / 2,
    }));

    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const speed = hoveredRef.current ? 1.45 : 0.85;
      elapsed += dt * speed;
      const theme = themeRef.current;

      drawArenaBackground(ctx, width, height, theme, elapsed);
      const blur = glowBlur(theme, 16);

      if (variant === 'aim-practice') {
        simTimer += dt * speed;
        const curr = targets[targetIdx];
        const tx = curr.x * width;
        const ty = curr.y * height;

        // Smooth flick cursor toward dot
        const pull = 1 - Math.exp(-5.8 * dt * speed);
        cursorX += (tx - cursorX) * pull;
        cursorY += (ty - cursorY) * pull;

        if (Math.hypot(tx - cursorX, ty - cursorY) < 9 || simTimer > 1.25) {
          burstX = tx;
          burstY = ty;
          burstLife = 0;
          simTimer = 0;
          targetIdx = (targetIdx + 1) % targets.length;
        }

        if (burstLife < 1) {
          burstLife += dt * 3.2;
          ctx.save();
          ctx.strokeStyle = hexToRgba(theme.accent, Math.max(0, 1 - burstLife));
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(burstX, burstY, 8 + burstLife * 24, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        const dot = targets[targetIdx];
        const dx = dot.x * width;
        const dy = dot.y * height;

        // Faint vector line from cursor to next dot
        ctx.save();
        ctx.strokeStyle = hexToRgba(theme.textMuted, 0.25);
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(cursorX, cursorY);
        ctx.lineTo(dx, dy);
        ctx.stroke();
        ctx.setLineDash([]);

        if (blur > 0) {
          ctx.shadowColor = theme.primary;
          ctx.shadowBlur = blur;
        }
        ctx.fillStyle = theme.primary;
        ctx.beginPath();
        ctx.arc(dx, dy, 9, 0, Math.PI * 2);
        ctx.fill();

        // Micro crosshair at simulated cursor
        ctx.shadowBlur = 0;
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cursorX - 5, cursorY);
        ctx.lineTo(cursorX + 5, cursorY);
        ctx.moveTo(cursorX, cursorY - 5);
        ctx.lineTo(cursorX, cursorY + 5);
        ctx.stroke();
        ctx.restore();
      } else if (variant === 'aim-click') {
        const cx = width / 2;
        const cy = height / 2;
        const targetR = Math.min(width, height) * 0.21;
        const spawnR = Math.min(width, height) * 0.48;
        const cycle = (elapsed * 0.72) % 1.25;
        const progress = Math.min(cycle, 1.0);
        const isHitFlash = cycle >= 0.96 && cycle <= 1.2;

        ctx.save();
        // Faint crosshairs
        ctx.strokeStyle = hexToRgba(theme.border, 0.9);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - spawnR - 8, cy);
        ctx.lineTo(cx + spawnR + 8, cy);
        ctx.moveTo(cx, cy - spawnR - 8);
        ctx.lineTo(cx, cy + spawnR + 8);
        ctx.stroke();

        // Fixed target ring
        if (blur > 0) {
          ctx.shadowColor = isHitFlash ? theme.perfectColor : theme.accent;
          ctx.shadowBlur = blur;
        }
        ctx.strokeStyle = isHitFlash ? theme.perfectColor : theme.accent;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
        ctx.stroke();

        // Outer shrinking ring
        if (cycle <= 1.03) {
          const r = spawnR + (targetR - spawnR) * progress;
          ctx.strokeStyle = hexToRgba(
            progress > 0.88 ? theme.perfectColor : theme.primary,
            Math.max(0.2, Math.min(1, progress * 1.4))
          );
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const flashP = (cycle - 1.0) / 0.25;
          ctx.strokeStyle = hexToRgba(theme.perfectColor, Math.max(0, 1 - flashP));
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, targetR + flashP * 22, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Mini timing bar at bottom
        const bw = width * 0.6;
        const bx = (width - bw) / 2;
        const by = height - 12;
        ctx.shadowBlur = 0;
        ctx.fillStyle = hexToRgba(theme.border, 0.9);
        ctx.fillRect(bx, by, bw, 2);
        ctx.fillStyle = theme.perfectColor;
        ctx.fillRect(cx - 8, by - 1, 16, 4);
        ctx.fillStyle = theme.text;
        ctx.fillRect(cx - 0.5, by - 3, 1, 8);
        ctx.restore();
      } else {
        // Silky figure-8 Lissajous snake
        const tx = width / 2 + Math.sin(elapsed * 1.55) * (width * 0.34);
        const ty = height / 2 + Math.sin(elapsed * 3.1) * (height * 0.26);

        segs[0].x += (tx - segs[0].x) * (1 - Math.exp(-8 * dt * speed));
        segs[0].y += (ty - segs[0].y) * (1 - Math.exp(-8 * dt * speed));

        for (let i = 1; i < snakeCount; i++) {
          const prev = segs[i - 1];
          const curr = segs[i];
          const dx = curr.x - prev.x;
          const dy = curr.y - prev.y;
          const d = Math.hypot(dx, dy) || 0.001;
          curr.x = prev.x + (dx / d) * 4.5;
          curr.y = prev.y + (dy / d) * 4.5;
        }

        // Orbiting collectible orb preview
        const ox = width * 0.5 + Math.cos(elapsed * 0.9) * (width * 0.25);
        const oy = height * 0.5 + Math.sin(elapsed * 0.9) * (height * 0.22);
        const orbCol = theme.secondary === theme.primary ? theme.accent : theme.secondary;

        ctx.save();
        if (blur > 0) {
          ctx.shadowColor = orbCol;
          ctx.shadowBlur = blur;
        }
        ctx.fillStyle = orbCol;
        ctx.beginPath();
        ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineCap = 'round';
        for (let i = snakeCount - 1; i >= 1; i--) {
          const t = 1 - i / snakeCount;
          if (blur > 0 && i % 3 === 0) {
            ctx.shadowColor = t > 0.5 ? theme.primary : theme.accent;
            ctx.shadowBlur = blur * t;
          } else {
            ctx.shadowBlur = 0;
          }
          ctx.strokeStyle = hexToRgba(theme.primary, 0.2 + t * 0.8);
          ctx.lineWidth = 1.6 + t * 7.2;
          ctx.beginPath();
          ctx.moveTo(segs[i].x, segs[i].y);
          ctx.lineTo(segs[i - 1].x, segs[i - 1].y);
          ctx.stroke();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [variant, themeRef]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full"
      style={{ display: 'block' }}
    />
  );
};
