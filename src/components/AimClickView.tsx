import React, { useEffect, useRef, useState } from 'react';
import { Home, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { StorageService } from '../core/StorageService';
import { AimClickEngine } from '../engines/AimClickEngine';
import type {
  AimClickConfig,
  AimClickResult,
  ClickEndMode,
  GamePhase,
  ShrinkSpeed,
} from '../types/game';

interface AimClickViewProps {
  onPhaseChange: (phase: GamePhase) => void;
  onSessionSaved: (record: AimClickResult) => void;
  onBackHome: () => void;
}

const ROUND_PRESETS = [10, 20, 30];
const TIMER_PRESETS = [15, 30, 60];
const SPEED_OPTIONS: { id: ShrinkSpeed; label: string; hint: string }[] = [
  { id: 'normal', label: 'Normal', hint: '0.96s' },
  { id: 'fast', label: 'Fast', hint: '0.68s' },
  { id: 'pro', label: 'Pro', hint: '0.48s' },
];

export const AimClickView: React.FC<AimClickViewProps> = ({
  onPhaseChange,
  onSessionSaved,
  onBackHome,
}) => {
  const { themeRef } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<AimClickEngine | null>(null);

  const primaryLabelRef = useRef<HTMLSpanElement>(null);
  const primaryValueRef = useRef<HTMLSpanElement>(null);
  const accElRef = useRef<HTMLSpanElement>(null);
  const streakElRef = useRef<HTMLSpanElement>(null);
  const lastElRef = useRef<HTMLSpanElement>(null);

  const [config, setConfig] = useState<AimClickConfig>({
    endMode: 'rounds',
    rounds: 20,
    duration: 30,
    speed: 'normal',
  });
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [result, setResult] = useState<AimClickResult | null>(null);

  const onPhaseRef = useRef(onPhaseChange);
  onPhaseRef.current = onPhaseChange;
  const onSavedRef = useRef(onSessionSaved);
  onSavedRef.current = onSessionSaved;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new AimClickEngine(canvas, config, {
      getTheme: () => themeRef.current,
      onHudUpdate: (hud) => {
        if (primaryLabelRef.current) primaryLabelRef.current.textContent = hud.primaryLabel;
        if (primaryValueRef.current) primaryValueRef.current.textContent = hud.primaryValue;
        if (accElRef.current) accElRef.current.textContent = `${hud.accuracyPct.toFixed(1)}%`;
        if (streakElRef.current) streakElRef.current.textContent = String(hud.streak);
        if (lastElRef.current) {
          lastElRef.current.textContent = hud.lastDeltaText;
          lastElRef.current.style.color =
            hud.lastRating === 'perfect'
              ? 'var(--perfect)'
              : hud.lastRating === 'early'
                ? 'var(--early)'
                : hud.lastRating === 'late' || hud.lastRating === 'miss'
                  ? 'var(--late)'
                  : 'var(--text-muted)';
        }
      },
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
        onPhaseRef.current(nextPhase);
      },
      onComplete: (res) => {
        const key = `${res.endMode}_${res.targetCount}_${res.speed}`;
        const isNewBest = StorageService.recordAimClickBest(key, res.accuracyPct);
        const enriched: AimClickResult = { ...res, isNewBest };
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

  const targetCount = config.endMode === 'rounds' ? config.rounds : config.duration;
  const bestAcc =
    StorageService.getBests().aimClick[`${config.endMode}_${targetCount}_${config.speed}`] ?? 0;

  return (
    <div className="arena-lock relative h-full w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair"
        style={{ backgroundColor: 'var(--bg)' }}
      />

      {/* Live Top HUD */}
      <div
        className="pointer-events-none fixed top-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 sm:gap-8 px-4 sm:px-5 py-2 border whitespace-nowrap"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg) 70%, transparent)',
          borderColor: 'var(--border)',
          backdropFilter: 'blur(6px)',
        }}
      >
        <div className="flex flex-col items-center">
          <span ref={primaryLabelRef} className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            {config.endMode === 'rounds' ? 'ROUND' : 'TIME'}
          </span>
          <span ref={primaryValueRef} className="font-mono-num text-base sm:text-lg font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--text)' }}>
            {config.endMode === 'rounds' ? `00 / ${config.rounds}` : `${config.duration.toFixed(1)}s`}
          </span>
        </div>

        <div className="h-6 w-px shrink-0" style={{ backgroundColor: 'var(--border)' }} />

        <div className="flex flex-col items-center">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Accuracy
          </span>
          <span ref={accElRef} className="font-mono-num text-base sm:text-lg font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--text)' }}>
            100.0%
          </span>
        </div>

        <div className="h-6 w-px shrink-0" style={{ backgroundColor: 'var(--border)' }} />

        <div className="flex flex-col items-center">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Streak
          </span>
          <span ref={streakElRef} className="font-mono-num text-base sm:text-lg font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--perfect)' }}>
            0
          </span>
        </div>

        <div className="h-6 w-px shrink-0" style={{ backgroundColor: 'var(--border)' }} />

        <div className="flex flex-col items-center min-w-[54px]">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Last
          </span>
          <span ref={lastElRef} className="font-mono-num text-base sm:text-lg font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
            —
          </span>
        </div>
      </div>

      {/* Controls while playing */}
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
                  02 // Precision Timing
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight mt-0.5" style={{ color: 'var(--text)' }}>
                  Aim Click
                </h1>
              </div>
              {bestAcc > 0 && (
                <div className="flex items-center gap-1.5 border px-2 py-1 font-mono-num text-[10px]" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  <Trophy size={11} style={{ color: 'var(--accent)' }} />
                  <span>PB: <strong style={{ color: 'var(--text)' }}>{bestAcc.toFixed(1)}%</strong></span>
                </div>
              )}
            </div>

            <p className="text-xs leading-relaxed mb-5" style={{ color: 'var(--text-muted)' }}>
              <strong style={{ color: 'var(--text)' }}>Left-click</strong> the exact instant the shrinking ring overlaps the inner target ring. Window: <span style={{ color: 'var(--perfect)' }}>±20ms PERFECT</span>.
            </p>

            {/* Mode Toggle: Rounds vs Timer */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-mono-num text-[10px] tracking-[0.14em] uppercase" style={{ color: 'var(--text-muted)' }}>
                  Format
                </span>
                <div className="flex border" style={{ borderColor: 'var(--border)' }}>
                  {(['rounds', 'timer'] as ClickEndMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, endMode: m }))}
                      className="px-2.5 py-0.5 font-mono-num text-[9px] uppercase cursor-pointer"
                      style={{
                        backgroundColor: config.endMode === m ? 'var(--primary)' : 'transparent',
                        color: config.endMode === m ? 'var(--bg)' : 'var(--text-muted)',
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(config.endMode === 'rounds' ? ROUND_PRESETS : TIMER_PRESETS).map((val) => {
                  const active =
                    config.endMode === 'rounds' ? config.rounds === val : config.duration === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        setConfig((prev) =>
                          prev.endMode === 'rounds'
                            ? { ...prev, rounds: val }
                            : { ...prev, duration: val }
                        )
                      }
                      className="border py-2 font-mono-num text-xs font-semibold cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg)',
                        color: active ? '#FFFFFF' : 'var(--text)',
                      }}
                    >
                      {config.endMode === 'rounds' ? `${val} Rounds` : `${val}s`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Shrink Speed Selector */}
            <div className="mb-6">
              <div className="font-mono-num text-[10px] tracking-[0.14em] uppercase mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Shrink Speed
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SPEED_OPTIONS.map((sp) => {
                  const active = config.speed === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, speed: sp.id }))}
                      className="flex flex-col items-center gap-0.5 border py-2 cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        backgroundColor: active ? 'var(--surface-elevated)' : 'var(--bg)',
                        color: active ? 'var(--text)' : 'var(--text-muted)',
                      }}
                    >
                      <span className="text-xs font-semibold">{sp.label}</span>
                      <span className="font-mono-num text-[9px] opacity-70">{sp.hint} align</span>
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

      {/* Post-Game Breakdown Overlay */}
      {phase === 'ended' && result && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md border p-6" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-start justify-between mb-5">
              <div>
                <div className="font-mono-num text-[10px] tracking-[0.16em] uppercase" style={{ color: 'var(--accent)' }}>
                  Timing Report // {result.speed.toUpperCase()}
                </div>
                <h2 className="font-display text-2xl font-bold mt-0.5" style={{ color: 'var(--text)' }}>
                  {result.accuracyPct.toFixed(1)}% Accuracy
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

            <div className="grid grid-cols-3 gap-2 mb-4">
              <div className="border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}>
                <div className="font-mono-num text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Avg Offset
                </div>
                <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--text)' }}>
                  {result.avgOffsetMs > 0 ? `+${result.avgOffsetMs}` : result.avgOffsetMs}
                  <span className="text-[11px] font-normal ml-0.5" style={{ color: 'var(--text-muted)' }}>ms</span>
                </div>
              </div>
              <div className="border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}>
                <div className="font-mono-num text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Perfect Streak
                </div>
                <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--perfect)' }}>
                  {result.bestStreak}
                </div>
              </div>
              <div className="border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}>
                <div className="font-mono-num text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Avg Error
                </div>
                <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--text)' }}>
                  ±{result.avgAbsOffsetMs}
                  <span className="text-[11px] font-normal ml-0.5" style={{ color: 'var(--text-muted)' }}>ms</span>
                </div>
              </div>
            </div>

            {/* Early vs Late Bias Bar */}
            <div className="mb-4 border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
              <div className="flex justify-between font-mono-num text-[10px] mb-1.5">
                <span style={{ color: 'var(--early)' }}>EARLY BIAS {result.earlyBiasPct}%</span>
                <span style={{ color: 'var(--late)' }}>LATE BIAS {result.lateBiasPct}%</span>
              </div>
              <div className="flex h-2 w-full overflow-hidden" style={{ backgroundColor: 'var(--surface-elevated)' }}>
                <div style={{ width: `${result.earlyBiasPct}%`, backgroundColor: 'var(--early)' }} />
                <div style={{ width: `${result.lateBiasPct}%`, backgroundColor: 'var(--late)' }} />
              </div>
            </div>

            {/* Rating Breakdown */}
            <div className="grid grid-cols-4 gap-1.5 mb-5 text-center font-mono-num">
              <div className="border py-2" style={{ borderColor: 'var(--border)' }}>
                <div className="text-[9px] uppercase" style={{ color: 'var(--perfect)' }}>Perfect</div>
                <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{result.perfectCount}</div>
              </div>
              <div className="border py-2" style={{ borderColor: 'var(--border)' }}>
                <div className="text-[9px] uppercase" style={{ color: 'var(--early)' }}>Early</div>
                <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{result.earlyCount}</div>
              </div>
              <div className="border py-2" style={{ borderColor: 'var(--border)' }}>
                <div className="text-[9px] uppercase" style={{ color: 'var(--late)' }}>Late</div>
                <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{result.lateCount}</div>
              </div>
              <div className="border py-2" style={{ borderColor: 'var(--border)' }}>
                <div className="text-[9px] uppercase" style={{ color: 'var(--text-muted)' }}>Miss</div>
                <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{result.missCount}</div>
              </div>
            </div>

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
