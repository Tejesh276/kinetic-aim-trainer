import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Trophy, Pause, Home } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { StorageService } from '../core/StorageService';
import { AimPracticeEngine } from '../engines/AimPracticeEngine';
import type {
  AimPracticeConfig,
  AimPracticeResult,
  DotSize,
  GamePhase,
} from '../types/game';

interface AimPracticeViewProps {
  onPhaseChange: (phase: GamePhase) => void;
  onSessionSaved: (record: AimPracticeResult) => void;
  onBackHome: () => void;
}

const DURATION_PRESETS = [15, 30, 60];
const DOT_SIZES: { id: DotSize; label: string; px: string }[] = [
  { id: 'small', label: 'Small', px: '14px' },
  { id: 'medium', label: 'Medium', px: '24px' },
  { id: 'large', label: 'Large', px: '36px' },
];

export const AimPracticeView: React.FC<AimPracticeViewProps> = ({
  onPhaseChange,
  onSessionSaved,
  onBackHome,
}) => {
  const { themeRef } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<AimPracticeEngine | null>(null);

  // Direct DOM refs for zero-React-render live HUD updates
  const timeElRef = useRef<HTMLSpanElement>(null);
  const scoreElRef = useRef<HTMLSpanElement>(null);
  const hpsElRef = useRef<HTMLSpanElement>(null);

  const [config, setConfig] = useState<AimPracticeConfig>({
    duration: 30,
    dotSize: 'medium',
  });
  const [customSecInput, setCustomSecInput] = useState<string>('45');
  const [isCustomDuration, setIsCustomDuration] = useState(false);

  const [phase, setPhase] = useState<GamePhase>('ready');
  const [result, setResult] = useState<AimPracticeResult | null>(null);

  const onPhaseRef = useRef(onPhaseChange);
  onPhaseRef.current = onPhaseChange;
  const onSavedRef = useRef(onSessionSaved);
  onSavedRef.current = onSessionSaved;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new AimPracticeEngine(canvas, config, {
      getTheme: () => themeRef.current,
      onHudUpdate: (hud) => {
        if (timeElRef.current) timeElRef.current.textContent = `${hud.timeLeftSec.toFixed(1)}s`;
        if (scoreElRef.current) scoreElRef.current.textContent = String(hud.score);
        if (hpsElRef.current) hpsElRef.current.textContent = hud.hps.toFixed(2);
      },
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
        onPhaseRef.current(nextPhase);
      },
      onComplete: (res) => {
        const key = `${res.duration}_${res.dotSize}`;
        const isNewBest = StorageService.recordAimPracticeBest(key, res.score);
        const enriched: AimPracticeResult = { ...res, isNewBest };
        StorageService.addSession(enriched);
        setResult(enriched);
        onSavedRef.current(enriched);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setConfig(config);
  }, [config]);

  // Gamer keyboard shortcuts: R (restart), Space (start/restart), Esc (pause/resume)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const engine = engineRef.current;
      if (!engine) return;
      const curPhase = engine.getPhase();

      if (e.code === 'KeyR') {
        e.preventDefault();
        setResult(null);
        engine.restart();
      } else if (e.code === 'Space') {
        if (curPhase === 'ready' || curPhase === 'ended') {
          e.preventDefault();
          setResult(null);
          engine.start();
        } else if (curPhase === 'paused') {
          e.preventDefault();
          engine.resume();
        }
      } else if (e.code === 'Escape') {
        if (curPhase === 'playing') {
          engine.pause();
        } else if (curPhase === 'paused') {
          onBackHome();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBackHome]);

  const applyCustomDuration = (raw: string) => {
    setCustomSecInput(raw);
    const num = Math.max(5, Math.min(300, Math.round(Number(raw) || 0)));
    if (Number(raw) >= 5) {
      setConfig((prev) => ({ ...prev, duration: num }));
    }
  };

  const bestForConfig =
    StorageService.getBests().aimPractice[`${config.duration}_${config.dotSize}`] ?? 0;

  return (
    <div className="arena-lock relative h-full w-full overflow-hidden">
      {/* Full-viewport HiDPI Canvas */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair"
        style={{ backgroundColor: 'var(--bg)' }}
      />

      {/* Minimalist Live Top HUD (Direct DOM updated, zero re-renders) */}
      <div className="pointer-events-none fixed top-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-5 sm:gap-10 px-4 sm:px-5 py-2 border whitespace-nowrap"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg) 70%, transparent)',
          borderColor: 'var(--border)',
          backdropFilter: 'blur(6px)',
        }}
      >
        <div className="flex flex-col items-center">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Time
          </span>
          <span ref={timeElRef} className="font-mono-num text-xl font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--text)' }}>
            {config.duration.toFixed(1)}s
          </span>
        </div>

        <div className="h-6 w-px shrink-0" style={{ backgroundColor: 'var(--border)' }} />

        <div className="flex flex-col items-center">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Score
          </span>
          <span ref={scoreElRef} className="font-mono-num text-xl font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--accent)' }}>
            0
          </span>
        </div>

        <div className="h-6 w-px shrink-0" style={{ backgroundColor: 'var(--border)' }} />

        <div className="flex flex-col items-center">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Hits/Sec
          </span>
          <span ref={hpsElRef} className="font-mono-num text-xl font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--text)' }}>
            0.00
          </span>
        </div>
      </div>

      {/* Bottom Right Quick Control Hint */}
      {phase === 'playing' && (
        <div className="fixed bottom-4 right-5 z-20 flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => engineRef.current?.pause()}
            className="flex h-7 items-center gap-1 border px-2 font-mono-num text-[10px] uppercase cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <Pause size={10} /> ESC
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.restart()}
            className="flex h-7 items-center gap-1 border px-2 font-mono-num text-[10px] uppercase cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <RotateCcw size={10} /> R
          </button>
        </div>
      )}

      {/* Ready Screen Overlay */}
      {phase === 'ready' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-none">
          <div
            className="pointer-events-auto w-full max-w-md border p-6"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)',
              borderColor: 'var(--border)',
              backdropFilter: 'blur(10px)',
            }}
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="font-mono-num text-[10px] tracking-[0.16em] uppercase" style={{ color: 'var(--accent)' }}>
                  01 // Speed &amp; Acquisition
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight mt-0.5" style={{ color: 'var(--text)' }}>
                  Aim Practice
                </h1>
              </div>
              {bestForConfig > 0 && (
                <div className="flex items-center gap-1.5 border px-2 py-1 font-mono-num text-[10px]" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  <Trophy size={11} style={{ color: 'var(--accent)' }} />
                  <span>PB: <strong style={{ color: 'var(--text)' }}>{bestForConfig}</strong></span>
                </div>
              )}
            </div>

            <p className="text-xs leading-relaxed mb-5" style={{ color: 'var(--text-muted)' }}>
              Touch or swipe across the dot with your cursor to instantly score <strong style={{ color: 'var(--text)' }}>+1</strong> and spawn the next target. No clicking required.
            </p>

            {/* Duration Selector */}
            <div className="mb-4">
              <div className="font-mono-num text-[10px] tracking-[0.14em] uppercase mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Session Duration
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {DURATION_PRESETS.map((sec) => {
                  const active = !isCustomDuration && config.duration === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        setIsCustomDuration(false);
                        setConfig((prev) => ({ ...prev, duration: sec }));
                      }}
                      className="border py-2 font-mono-num text-xs font-semibold cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg)',
                        color: active ? '#FFFFFF' : 'var(--text)',
                      }}
                    >
                      {sec}s
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomDuration(true);
                    applyCustomDuration(customSecInput);
                  }}
                  className="border py-2 font-mono-num text-xs font-semibold cursor-pointer transition-colors"
                  style={{
                    borderColor: isCustomDuration ? 'var(--accent)' : 'var(--border)',
                    backgroundColor: isCustomDuration ? 'var(--accent)' : 'var(--bg)',
                    color: isCustomDuration ? '#FFFFFF' : 'var(--text)',
                  }}
                >
                  Custom
                </button>
              </div>
              {isCustomDuration && (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={customSecInput}
                    onChange={(e) => applyCustomDuration(e.target.value)}
                    className="w-24 border px-2.5 py-1.5 font-mono-num text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  />
                  <span className="font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    seconds (5–300)
                  </span>
                </div>
              )}
            </div>

            {/* Dot Size Selector */}
            <div className="mb-6">
              <div className="font-mono-num text-[10px] tracking-[0.14em] uppercase mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Dot Size
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {DOT_SIZES.map((s) => {
                  const active = config.dotSize === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, dotSize: s.id }))}
                      className="flex flex-col items-center gap-0.5 border py-2 cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        backgroundColor: active ? 'var(--surface-elevated)' : 'var(--bg)',
                        color: active ? 'var(--text)' : 'var(--text-muted)',
                      }}
                    >
                      <span className="text-xs font-semibold">{s.label}</span>
                      <span className="font-mono-num text-[9px] opacity-70">{s.px} radius</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setResult(null);
                engineRef.current?.start();
              }}
              className="flex w-full items-center justify-center gap-2 py-3 font-mono-num text-xs font-bold tracking-[0.14em] uppercase cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--bg)',
              }}
            >
              <Play size={13} fill="currentColor" />
              Start Session [Space]
            </button>
          </div>
        </div>
      )}

      {/* Paused Overlay */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-sm">
          <div className="w-full max-w-xs border p-6 text-center" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="font-mono-num text-[10px] tracking-[0.16em] uppercase mb-1" style={{ color: 'var(--accent)' }}>
              Suspended
            </div>
            <h2 className="font-display text-2xl font-bold mb-5" style={{ color: 'var(--text)' }}>
              Paused
            </h2>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.resume()}
                className="flex w-full items-center justify-center gap-2 py-2.5 font-mono-num text-xs font-bold uppercase cursor-pointer"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--bg)' }}
              >
                <Play size={12} fill="currentColor" /> Resume [Space]
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restart()}
                className="flex w-full items-center justify-center gap-2 border py-2.5 font-mono-num text-xs uppercase cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                <RotateCcw size={12} /> Restart [R]
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="flex w-full items-center justify-center gap-2 border py-2.5 font-mono-num text-xs uppercase cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                <Home size={12} /> Menu [Esc]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Session Results Overlay */}
      {phase === 'ended' && result && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md border p-6" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-start justify-between mb-5">
              <div>
                <div className="font-mono-num text-[10px] tracking-[0.16em] uppercase" style={{ color: 'var(--accent)' }}>
                  Session Complete // {result.duration}s {result.dotSize}
                </div>
                <h2 className="font-display text-2xl font-bold mt-0.5" style={{ color: 'var(--text)' }}>
                  Performance Report
                </h2>
              </div>
              {result.isNewBest && (
                <div
                  className="flex items-center gap-1 px-2.5 py-1 font-mono-num text-[10px] font-bold tracking-wider uppercase"
                  style={{ backgroundColor: 'var(--perfect)', color: '#000000' }}
                >
                  <Trophy size={11} /> New PB
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 mb-5">
              <div className="border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}>
                <div className="font-mono-num text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Total Hits
                </div>
                <div className="font-mono-num text-2xl font-bold mt-1" style={{ color: 'var(--accent)' }}>
                  {result.score}
                </div>
              </div>
              <div className="border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}>
                <div className="font-mono-num text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Avg Hits/Sec
                </div>
                <div className="font-mono-num text-2xl font-bold mt-1" style={{ color: 'var(--text)' }}>
                  {result.avgHps.toFixed(2)}
                </div>
              </div>
              <div className="border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}>
                <div className="font-mono-num text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Avg Target Time
                </div>
                <div className="font-mono-num text-2xl font-bold mt-1" style={{ color: 'var(--text)' }}>
                  {result.avgTimeMs}<span className="text-xs font-normal ml-0.5" style={{ color: 'var(--text-muted)' }}>ms</span>
                </div>
              </div>
            </div>

            {/* Time-to-Target Sparkline */}
            {result.splits.length > 2 && (
              <div className="mb-5 border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                <div className="flex items-center justify-between font-mono-num text-[9px] uppercase mb-2" style={{ color: 'var(--text-muted)' }}>
                  <span>Time-to-Target Trend</span>
                  <span>Fastest: <strong style={{ color: 'var(--perfect)' }}>{result.bestTimeMs}ms</strong></span>
                </div>
                <div className="flex h-14 items-end gap-[2px]">
                  {(() => {
                    const max = Math.max(...result.splits, 200);
                    return result.splits.map((ms, i) => {
                      const pct = Math.max(8, (ms / max) * 100);
                      return (
                        <div
                          key={i}
                          className="flex-1"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: ms <= result.avgTimeMs ? 'var(--primary)' : 'var(--accent)',
                            opacity: 0.78,
                          }}
                          title={`${Math.round(ms)}ms`}
                        />
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  engineRef.current?.restart();
                }}
                className="flex flex-1 items-center justify-center gap-2 py-2.5 font-mono-num text-xs font-bold uppercase cursor-pointer"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--bg)' }}
              >
                <RotateCcw size={13} /> Run Again [R]
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="flex items-center justify-center gap-1.5 border px-4 py-2.5 font-mono-num text-xs uppercase cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                <Home size={13} /> Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
