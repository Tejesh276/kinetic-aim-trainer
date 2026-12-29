import React, { useState } from 'react';
import { ArrowRight, Trophy, Zap } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { ModePreviewCanvas } from './ModePreviewCanvas';
import type { GameMode, PersonalBests } from '../types/game';

interface HomeHubProps {
  onSelectMode: (mode: GameMode) => void;
  bests: PersonalBests;
}

interface ModeCardDef {
  id: Exclude<GameMode, 'home'>;
  index: string;
  title: string;
  tag: string;
  description: string;
  statLabel: string;
  statValue: string;
  shortcut: string;
}

export const HomeHub: React.FC<HomeHubProps> = ({ onSelectMode, bests }) => {
  const { themeRef, activeTheme, setStudioOpen } = useTheme();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const topPractice = Object.values(bests.aimPractice).reduce((m, v) => Math.max(m, v), 0);
  const topClickAcc = Object.values(bests.aimClick).reduce((m, v) => Math.max(m, v), 0);

  const cards: ModeCardDef[] = [
    {
      id: 'aim-practice',
      index: '01',
      title: 'Aim Practice',
      tag: 'SPEED & ACQUISITION',
      description:
        'Instant cursor-contact target scoring. Continuous collision detection guarantees zero skipped flicks even on high-DPI sweeps.',
      statLabel: 'BEST HITS',
      statValue: topPractice > 0 ? `${topPractice}` : '—',
      shortcut: 'HOVER / FLICK',
    },
    {
      id: 'aim-click',
      index: '02',
      title: 'Aim Click',
      tag: 'PRECISION TIMING',
      description:
        'Synchronize left-clicks to the shrinking alignment ring. Sub-millisecond delta readout with live early vs. late distribution bar.',
      statLabel: 'BEST ACC',
      statValue: topClickAcc > 0 ? `${topClickAcc.toFixed(1)}%` : '—',
      shortcut: 'LEFT CLICK',
    },
    {
      id: 'cursor-snake',
      index: '03',
      title: 'Cursor Snake',
      tag: 'FLUID TRACKING',
      description:
        'Guide a silk-smooth inverse-kinematics chain through energy orbs, shrinking safe zones, and accelerating hazard pulses.',
      statLabel: 'HIGH SCORE',
      statValue: bests.cursorSnake > 0 ? `${bests.cursorSnake}` : '—',
      shortcut: 'TRACK & WEAVE',
    },
  ];

  return (
    <main
      className="relative flex h-full w-full flex-col overflow-y-auto pt-12"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      {/* Subtle architectural background grid for Neon / grid-enabled themes */}
      {activeTheme.showGrid && (
        <div
          className="pointer-events-none fixed inset-0 opacity-20"
          style={{
            backgroundImage: `linear-gradient(to right, ${activeTheme.primary}22 1px, transparent 1px), linear-gradient(to bottom, ${activeTheme.primary}22 1px, transparent 1px)`,
            backgroundSize: '48px 48px',
          }}
        />
      )}

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-10 md:py-14">
        {/* Hero Header */}
        <div className="mb-10 flex flex-col gap-4 md:mb-12 md:flex-row md:items-end md:justify-between">
          <div>
            <div
              className="mb-3 inline-flex items-center gap-2 border px-2.5 py-1 font-mono-num text-[10px] tracking-[0.16em] uppercase"
              style={{
                borderColor: 'var(--border)',
                color: 'var(--text-muted)',
                backgroundColor: 'var(--surface)',
              }}
            >
              <Zap size={11} style={{ color: 'var(--accent)' }} />
              <span>Zero-Latency HiDPI Engine // Δt Physics</span>
            </div>
            <h1
              className="font-display text-4xl font-bold tracking-[-0.03em] sm:text-5xl md:text-6xl leading-[0.95]"
              style={{ color: 'var(--text)' }}
            >
              PRECISION
              <span style={{ color: 'var(--accent)' }}>.</span>
              <br />
              TRAINER
            </h1>
          </div>

          <div className="flex flex-col items-start md:items-end gap-2 max-w-sm">
            <p className="text-xs leading-relaxed md:text-right" style={{ color: 'var(--text-muted)' }}>
              Built for 60Hz, 144Hz, and 240Hz monitors. Raw pointer input runs directly inside
              the animation loop with zero React frame overhead.
            </p>
            <div className="flex items-center gap-3 font-mono-num text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
              <span><kbd className="border px-1.5 py-0.5 mr-1" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>SPACE</kbd>START</span>
              <span><kbd className="border px-1.5 py-0.5 mr-1" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>R</kbd>RESTART</span>
              <span><kbd className="border px-1.5 py-0.5 mr-1" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>ESC</kbd>PAUSE</span>
            </div>
          </div>
        </div>

        {/* 3 Interactive Mode Cards with Live Animated Mini-Previews */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {cards.map((card) => {
            const isHovered = hoveredId === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectMode(card.id)}
                onMouseEnter={() => setHoveredId(card.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="group relative flex flex-col border text-left transition-all duration-150 cursor-pointer outline-none"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: isHovered ? 'var(--accent)' : 'var(--border)',
                  boxShadow:
                    isHovered && activeTheme.glowIntensity > 20
                      ? `0 0 ${Math.round(activeTheme.glowIntensity * 0.28)}px ${activeTheme.accent}33`
                      : 'none',
                }}
              >
                {/* Live Mini Preview Canvas */}
                <div
                  className="relative h-40 w-full overflow-hidden border-b"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <ModePreviewCanvas
                    variant={card.id}
                    themeRef={themeRef}
                    hovered={isHovered}
                  />
                  {/* Corner index badge */}
                  <div
                    className="absolute left-3 top-2.5 font-mono-num text-[10px] font-semibold tracking-[0.14em]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {card.index} // {card.shortcut}
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-5">
                  <div
                    className="font-mono-num text-[10px] font-medium tracking-[0.14em] uppercase mb-1"
                    style={{ color: 'var(--accent)' }}
                  >
                    {card.tag}
                  </div>
                  <h2
                    className="font-display text-xl font-bold tracking-tight mb-2"
                    style={{ color: 'var(--text)' }}
                  >
                    {card.title}
                  </h2>
                  <p
                    className="text-xs leading-relaxed flex-1 mb-5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {card.description}
                  </p>

                  {/* Footer Metrics & Launch Trigger */}
                  <div
                    className="flex items-center justify-between border-t pt-3.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center gap-2">
                      <Trophy size={12} style={{ color: 'var(--text-muted)' }} />
                      <div>
                        <div
                          className="font-mono-num text-[9px] tracking-[0.12em] uppercase"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {card.statLabel}
                        </div>
                        <div
                          className="font-mono-num text-sm font-semibold leading-none mt-0.5"
                          style={{ color: 'var(--text)' }}
                        >
                          {card.statValue}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold tracking-[0.1em] uppercase transition-transform duration-150 group-hover:translate-x-1"
                      style={{ color: isHovered ? 'var(--accent)' : 'var(--text)' }}
                    >
                      <span>PLAY</span>
                      <ArrowRight size={13} />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Status Strip */}
        <div
          className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-4 font-mono-num text-[10px] tracking-[0.1em] uppercase"
          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
        >
          <div className="flex items-center gap-4">
            <span>
              ACTIVE THEME:{' '}
              <strong style={{ color: 'var(--text)' }}>{activeTheme.name}</strong>
            </span>
            <span>
              GLOW:{' '}
              <strong style={{ color: 'var(--text)' }}>{activeTheme.glowIntensity}%</strong>
            </span>
            <span>
              TRAIL:{' '}
              <strong style={{ color: 'var(--text)' }}>
                {activeTheme.cursorTrail ? 'ON' : 'OFF'}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            className="underline underline-offset-4 cursor-pointer transition-colors"
            style={{ color: 'var(--text)' }}
          >
            Customize Palette →
          </button>
        </div>
      </div>
    </main>
  );
};
