import React, { useEffect, useRef } from 'react';
import { Check, RotateCcw, Save, Trash2, X } from 'lucide-react';
import {
  DEFAULT_CUSTOM_DRAFT,
  MONOCHROME_THEME,
  NEON_THEME,
  buildCustomPalette,
  useTheme,
} from '../context/ThemeContext';
import { drawArenaBackground, glowBlur, hexToRgba, resizeHiDPICanvas } from '../core/canvasUtils';

export const ThemeStudio: React.FC = () => {
  const {
    studioOpen,
    setStudioOpen,
    activeTheme,
    customThemes,
    draft,
    updateDraft,
    previewingDraft,
    setPreviewingDraft,
    selectTheme,
    saveCustomTheme,
    deleteCustomTheme,
  } = useTheme();

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewPalette = buildCustomPalette(draft, 'studio-preview');
  const previewPaletteRef = useRef(previewPalette);
  previewPaletteRef.current = previewPalette;

  // Live animated mini-arena preview inside the studio panel
  useEffect(() => {
    if (!studioOpen) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let width = 300;
    let height = 130;
    const resize = () => {
      const sz = resizeHiDPICanvas(canvas, ctx);
      width = sz.width;
      height = sz.height;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0;
    let last = performance.now();
    let t = 0;

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      t += dt;
      const p = previewPaletteRef.current;
      drawArenaBackground(ctx, width, height, p, t);
      const blur = glowBlur(p, 20);

      // Left: Aim Practice dot
      ctx.save();
      if (blur > 0) {
        ctx.shadowColor = p.primary;
        ctx.shadowBlur = blur;
      }
      ctx.fillStyle = p.primary;
      ctx.beginPath();
      ctx.arc(width * 0.22, height * 0.5, 13 + Math.sin(t * 3) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Center: Aim Click target ring
      const cx = width * 0.52;
      const cy = height * 0.5;
      const pr = (t * 0.8) % 1;
      ctx.save();
      if (blur > 0) {
        ctx.shadowColor = p.accent;
        ctx.shadowBlur = blur;
      }
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(p.primary, Math.max(0.2, 1 - Math.abs(1 - pr) * 0.6));
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 42 - pr * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Right: Snake curve sample
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 10; i >= 1; i--) {
        const k = 1 - i / 10;
        const x = width * 0.84 - i * 4;
        const y = height * 0.5 + Math.sin(t * 4 - i * 0.5) * 18;
        const px = width * 0.84 - (i - 1) * 4;
        const py = height * 0.5 + Math.sin(t * 4 - (i - 1) * 0.5) * 18;
        if (blur > 0 && i % 2 === 0) {
          ctx.shadowColor = p.primary;
          ctx.shadowBlur = blur * k;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.strokeStyle = hexToRgba(p.primary, 0.25 + k * 0.75);
        ctx.lineWidth = 2 + k * 6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
      ctx.restore();

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [studioOpen]);

  if (!studioOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Subtle transparent scrim to keep live canvas visible behind */}
      <div
        className="flex-1 bg-black/30"
        onClick={() => setStudioOpen(false)}
      />

      <aside
        className="animate-slide-in flex h-full w-full max-w-sm flex-col border-l overflow-y-auto"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <div className="font-mono-num text-[10px] tracking-[0.16em] uppercase" style={{ color: 'var(--accent)' }}>
              Global Engine
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight" style={{ color: 'var(--text)' }}>
              Theme Studio
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setStudioOpen(false)}
            className="flex h-8 w-8 items-center justify-center border cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-5 p-5">
          {/* Built-in Presets */}
          <div>
            <div className="font-mono-num text-[10px] tracking-[0.14em] uppercase mb-2" style={{ color: 'var(--text-muted)' }}>
              Built-in Presets
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[MONOCHROME_THEME, NEON_THEME].map((preset) => {
                const selected = !previewingDraft && activeTheme.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectTheme(preset.id)}
                    className="flex flex-col gap-2 border p-2.5 text-left cursor-pointer transition-colors"
                    style={{
                      borderColor: selected ? 'var(--accent)' : 'var(--border)',
                      backgroundColor: 'var(--surface-elevated)',
                    }}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-1">
                        <span className="h-3 w-3 border border-white/20" style={{ backgroundColor: preset.bg }} />
                        <span className="h-3 w-3" style={{ backgroundColor: preset.primary }} />
                        <span className="h-3 w-3" style={{ backgroundColor: preset.accent }} />
                      </div>
                      {selected && <Check size={12} style={{ color: 'var(--accent)' }} />}
                    </div>
                    <span className="text-[11px] font-medium" style={{ color: 'var(--text)' }}>
                      {preset.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Real-Time Preview */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono-num text-[10px] tracking-[0.14em] uppercase" style={{ color: 'var(--text-muted)' }}>
                Live Preview
              </span>
              <button
                type="button"
                onClick={() => setPreviewingDraft(!previewingDraft)}
                className="font-mono-num text-[9px] tracking-wider uppercase px-1.5 py-0.5 border cursor-pointer"
                style={{
                  borderColor: previewingDraft ? 'var(--accent)' : 'var(--border)',
                  color: previewingDraft ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {previewingDraft ? 'Live on App' : 'Preview on App'}
              </button>
            </div>
            <div
              className="h-28 w-full border overflow-hidden"
              style={{ borderColor: 'var(--border)' }}
            >
              <canvas ref={previewCanvasRef} className="block w-full h-full" />
            </div>
          </div>

          {/* Customizer Controls */}
          <div className="flex flex-col gap-3.5 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <span className="font-mono-num text-[10px] tracking-[0.14em] uppercase" style={{ color: 'var(--text-muted)' }}>
                Custom Configuration
              </span>
              <button
                type="button"
                onClick={() => updateDraft(DEFAULT_CUSTOM_DRAFT)}
                className="flex items-center gap-1 font-mono-num text-[10px] uppercase cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <RotateCcw size={10} />
                Reset
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
                Preset Name
              </span>
              <input
                type="text"
                value={draft.name}
                maxLength={24}
                onChange={(e) => updateDraft({ name: e.target.value })}
                className="border px-2.5 py-1.5 text-xs outline-none font-mono-num"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              />
            </label>

            {/* Color Pickers */}
            <div className="grid grid-cols-1 gap-2.5">
              {[
                { label: 'Canvas Background', key: 'bg' as const, val: draft.bg },
                { label: 'Primary Target / Snake', key: 'primary' as const, val: draft.primary },
                { label: 'Accent / Timing Ring', key: 'accent' as const, val: draft.accent },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between border px-2.5 py-2"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
                >
                  <span className="text-[11px]" style={{ color: 'var(--text)' }}>
                    {item.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
                      {item.val}
                    </span>
                    <input
                      type="color"
                      value={item.val}
                      onChange={(e) => updateDraft({ [item.key]: e.target.value })}
                      className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Glow Intensity Slider */}
            <div className="flex flex-col gap-1.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px]" style={{ color: 'var(--text)' }}>
                  Glow / Bloom Intensity
                </span>
                <span className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                  {draft.glowIntensity}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={draft.glowIntensity}
                onChange={(e) => updateDraft({ glowIntensity: Number(e.target.value) })}
                className="kinetic-slider w-full"
              />
            </div>

            {/* Toggles */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => updateDraft({ cursorTrail: !draft.cursorTrail })}
                className="flex items-center justify-between border px-2.5 py-2 text-[11px] cursor-pointer"
                style={{
                  borderColor: draft.cursorTrail ? 'var(--accent)' : 'var(--border)',
                  backgroundColor: draft.cursorTrail ? 'var(--surface-elevated)' : 'var(--bg)',
                  color: 'var(--text)',
                }}
              >
                <span>Cursor Trail</span>
                <span className="font-mono-num text-[10px]" style={{ color: draft.cursorTrail ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {draft.cursorTrail ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => updateDraft({ showGrid: !draft.showGrid })}
                className="flex items-center justify-between border px-2.5 py-2 text-[11px] cursor-pointer"
                style={{
                  borderColor: draft.showGrid ? 'var(--accent)' : 'var(--border)',
                  backgroundColor: draft.showGrid ? 'var(--surface-elevated)' : 'var(--bg)',
                  color: 'var(--text)',
                }}
              >
                <span>Cyber Grid</span>
                <span className="font-mono-num text-[10px]" style={{ color: draft.showGrid ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {draft.showGrid ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => saveCustomTheme()}
              className="mt-1 flex w-full items-center justify-center gap-2 py-2.5 font-mono-num text-xs font-semibold tracking-[0.12em] uppercase cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--bg)',
              }}
            >
              <Save size={13} />
              Save Custom Theme
            </button>
          </div>

          {/* Saved Custom Themes List */}
          {customThemes.length > 0 && (
            <div className="border-t pt-4" style={{ borderColor: 'var(--border)' }}>
              <div className="font-mono-num text-[10px] tracking-[0.14em] uppercase mb-2" style={{ color: 'var(--text-muted)' }}>
                Saved Presets ({customThemes.length})
              </div>
              <div className="flex flex-col gap-1.5">
                {customThemes.map((t) => {
                  const active = !previewingDraft && activeTheme.id === t.id;
                  return (
                    <div
                      key={t.id}
                      className="flex items-center justify-between border px-2.5 py-2"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        backgroundColor: 'var(--surface-elevated)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => selectTheme(t.id)}
                        className="flex flex-1 items-center gap-2.5 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-0.5">
                          <span className="h-3 w-3 border border-white/20" style={{ backgroundColor: t.bg }} />
                          <span className="h-3 w-3" style={{ backgroundColor: t.primary }} />
                          <span className="h-3 w-3" style={{ backgroundColor: t.accent }} />
                        </div>
                        <span className="text-xs font-medium truncate" style={{ color: 'var(--text)' }}>
                          {t.name}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCustomTheme(t.id)}
                        className="p-1 cursor-pointer hover:opacity-80"
                        style={{ color: 'var(--text-muted)' }}
                        title="Delete preset"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
