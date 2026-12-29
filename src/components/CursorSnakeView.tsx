import React, { useEffect, useRef, useState } from 'react';
import { Home, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { StorageService } from '../core/StorageService';
import { CursorSnakeEngine } from '../engines/CursorSnakeEngine';
import type { CursorSnakeResult, GamePhase } from '../types/game';

interface CursorSnakeViewProps {
  onPhaseChange: (phase: GamePhase) => void;
  onSessionSaved: (record: CursorSnakeResult) => void;
  onBackHome: () => void;
}

export const CursorSnakeView: React.FC<CursorSnakeViewProps> = ({
  onPhaseChange,
  onSessionSaved,
  onBackHome,
}) => {
  const { themeRef } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<CursorSnakeEngine | null>(null);

  const timeElRef = useRef<HTMLSpanElement>(null);
  const speedElRef = useRef<HTMLSpanElement>(null);
  const levelElRef = useRef<HTMLSpanElement>(null);
  const scoreElRef = useRef<HTMLSpanElement>(null);
  const comboElRef = useRef<HTMLSpanElement>(null);

  const [phase, setPhase] = useState<GamePhase>('ready');
  const [result, setResult] = useState<CursorSnakeResult | null>(null);

  const onPhaseRef = useRef(onPhaseChange);
  onPhaseRef.current = onPhaseChange;
  const onSavedRef = useRef(onSessionSaved);
  onSavedRef.current = onSessionSaved;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new CursorSnakeEngine(canvas, {
      getTheme: () => themeRef.current,
      onHudUpdate: (hud) => {
        if (timeElRef.current) timeElRef.current.textContent = `${hud.survivalTimeSec.toFixed(1)}s`;
        if (speedElRef.current) speedElRef.current.textContent = `${hud.speedMultiplier.toFixed(2)}x`;
        if (levelElRef.current) levelElRef.current.textContent = `LVL ${hud.level}`;
        if (scoreElRef.current) scoreElRef.current.textContent = String(hud.score);
        if (comboElRef.current) comboElRef.current.textContent = `x${hud.combo}`;
      },
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
        onPhaseRef.current(nextPhase);
      },
      onComplete: (res) => {
        const isNewBest = StorageService.recordCursorSnakeBest(
          res.score,
          res.survivalTimeSec
        );
        const enriched: CursorSnakeResult = { ...res, isNewBest };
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

  const bests = StorageService.getBests();

  return (
    <div className="arena-lock relative h-full w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair"
        style={{ backgroundColor: 'var(--bg)' }}
      />

      {/* Live Top HUD */}
      <div
        className="pointer-events-none fixed top-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3.5 sm:gap-7 px-4 sm:px-5 py-2 border whitespace-nowrap"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg) 70%, transparent)',
          borderColor: 'var(--border)',
          backdropFilter: 'blur(6px)',
        }}
      >
        <div className="flex flex-col items-center">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Survival
          </span>
          <span ref={timeElRef} className="font-mono-num text-base sm:text-lg font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--text)' }}>
            0.0s
          </span>
        </div>

        <div className="h-6 w-px shrink-0" style={{ backgroundColor: 'var(--border)' }} />

        <div className="flex flex-col items-center">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Speed
          </span>
          <span ref={speedElRef} className="font-mono-num text-base sm:text-lg font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--accent)' }}>
            1.00x
          </span>
        </div>

        <div className="h-6 w-px shrink-0" style={{ backgroundColor: 'var(--border)' }} />

        <div className="flex flex-col items-center">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Tier
          </span>
          <span ref={levelElRef} className="font-mono-num text-base sm:text-lg font-bold leading-none mt-1 whitespace-nowrap" style={{ color: 'var(--text)' }}>
            LVL 1
          </span>
        </div>

        <div className="h-6 w-px shrink-0" style={{ backgroundColor: 'var(--border)' }} />

        <div className="flex flex-col items-center">
          <span className="font-mono-num text-[9px] tracking-[0.16em] uppercase" style={{ color: 'var(--text-muted)' }}>
            Score
          </span>
          <div className="flex items-baseline gap-1.5 mt-1 whitespace-nowrap">
            <span ref={scoreElRef} className="font-mono-num text-base sm:text-lg font-bold leading-none" style={{ color: 'var(--text)' }}>
              0
            </span>
            <span ref={comboElRef} className="font-mono-num text-[10px] font-bold" style={{ color: 'var(--perfect)' }}>
              x1
            </span>
          </div>
        </div>
      </div>

      {/* Quick controls while playing */}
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

      {/* Ready Screen Overlay (semi-transparent so live silk snake plays behind!) */}
      {phase === 'ready' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-none">
          <div
            className="pointer-events-auto w-full max-w-md border p-6"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--surface) 84%, transparent)',
              borderColor: 'var(--border)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="font-mono-num text-[10px] tracking-[0.16em] uppercase" style={{ color: 'var(--accent)' }}>
                  03 // Fluid Tracking
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight mt-0.5" style={{ color: 'var(--text)' }}>
                  Cursor Snake
                </h1>
              </div>
              {bests.cursorSnake > 0 && (
                <div className="flex items-center gap-1.5 border px-2 py-1 font-mono-num text-[10px]" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  <Trophy size={11} style={{ color: 'var(--accent)' }} />
                  <span>PB: <strong style={{ color: 'var(--text)' }}>{bests.cursorSnake}</strong></span>
                </div>
              )}
            </div>

            <p className="text-xs leading-relaxed mb-5" style={{ color: 'var(--text-muted)' }}>
              Lead a flexible inverse-kinematics snake smoothly across the arena. Speed and difficulty scale every <strong style={{ color: 'var(--text)' }}>15 seconds</strong>.
            </p>

            <div className="grid grid-cols-3 gap-2 mb-6 font-mono-num text-[10px]">
              <div className="border p-2.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                <div className="font-bold uppercase mb-0.5" style={{ color: 'var(--perfect)' }}>Orbs</div>
                <div style={{ color: 'var(--text-muted)' }}>Combo, score &amp; length</div>
              </div>
              <div className="border p-2.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                <div className="font-bold uppercase mb-0.5" style={{ color: 'var(--danger)' }}>Hazards</div>
                <div style={{ color: 'var(--text-muted)' }}>Telegraphed pulse dodge</div>
              </div>
              <div className="border p-2.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                <div className="font-bold uppercase mb-0.5" style={{ color: 'var(--accent)' }}>Zone</div>
                <div style={{ color: 'var(--text-muted)' }}>Stay inside dashed ring</div>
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
              Launch Run [Space]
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

      {/* Post-Run Summary */}
      {phase === 'ended' && result && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md border p-6" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-start justify-between mb-5">
              <div>
                <div className="font-mono-num text-[10px] tracking-[0.16em] uppercase" style={{ color: 'var(--danger)' }}>
                  Run Terminated // LVL {result.maxLevel}
                </div>
                <h2 className="font-display text-2xl font-bold mt-0.5" style={{ color: 'var(--text)' }}>
                  {result.score} Points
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
                  Survival
                </div>
                <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--text)' }}>
                  {result.survivalTimeSec.toFixed(1)}s
                </div>
              </div>
              <div className="border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}>
                <div className="font-mono-num text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Peak Speed
                </div>
                <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--accent)' }}>
                  {result.maxSpeedMultiplier.toFixed(2)}x
                </div>
              </div>
              <div className="border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}>
                <div className="font-mono-num text-[9px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Orbs
                </div>
                <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--perfect)' }}>
                  {result.orbsCollected}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-5 font-mono-num text-xs">
              <div className="flex justify-between border px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Max Combo</span>
                <span className="font-bold" style={{ color: 'var(--text)' }}>x{result.maxCombo}</span>
              </div>
              <div className="flex justify-between border px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Near Misses</span>
                <span className="font-bold" style={{ color: 'var(--text)' }}>{result.nearMisses}</span>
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
