import React, { useState, useRef, useEffect } from 'react';
import {
  Crosshair,
  History,
  Palette,
  Volume2,
  VolumeX,
  Activity,
  Target,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import type { AudioSettings, GameMode } from '../types/game';

interface TopBarProps {
  mode: GameMode;
  onSelectMode: (mode: GameMode) => void;
  audio: AudioSettings;
  onChangeAudio: (next: AudioSettings) => void;
  onOpenHistory: () => void;
  /** Keep compact & unobtrusive during active gameplay */
  dimmed?: boolean;
}

const NAV_ITEMS: { id: GameMode; label: string; short: string; icon: React.ReactNode }[] = [
  { id: 'aim-practice', label: 'Aim Practice', short: 'PRACTICE', icon: <Crosshair size={13} /> },
  { id: 'aim-click', label: 'Aim Click', short: 'CLICK', icon: <Target size={13} /> },
  { id: 'cursor-snake', label: 'Cursor Snake', short: 'SNAKE', icon: <Activity size={13} /> },
];

export const TopBar: React.FC<TopBarProps> = ({
  mode,
  onSelectMode,
  audio,
  onChangeAudio,
  onOpenHistory,
  dimmed = false,
}) => {
  const { activeTheme, selectTheme, studioOpen, setStudioOpen } = useTheme();
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const audioRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (audioRef.current && !audioRef.current.contains(e.target as Node)) {
        setAudioMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <header
      className="fixed top-0 left-0 right-0 z-40 flex h-12 items-center justify-between border-b px-4 transition-opacity duration-200 select-none"
      style={{
        backgroundColor: dimmed ? 'color-mix(in srgb, var(--bg) 78%, transparent)' : 'var(--surface)',
        borderColor: 'var(--border)',
        opacity: dimmed ? 0.32 : 1,
        backdropFilter: 'blur(8px)',
      }}
      onMouseEnter={(e) => {
        if (dimmed) e.currentTarget.style.opacity = '1';
      }}
      onMouseLeave={(e) => {
        if (dimmed && !audioMenuOpen) e.currentTarget.style.opacity = '0.32';
      }}
    >
      {/* Brand / Home */}
      <button
        type="button"
        onClick={() => onSelectMode('home')}
        className="flex items-center gap-2.5 cursor-pointer group outline-none"
        title="Return to Home Hub (Esc)"
      >
        <span
          className="inline-block h-2.5 w-2.5 transition-transform duration-150 group-hover:scale-125"
          style={{
            backgroundColor: 'var(--accent)',
            boxShadow:
              activeTheme.glowIntensity > 20
                ? `0 0 ${Math.round(activeTheme.glowIntensity * 0.14)}px var(--accent)`
                : 'none',
          }}
        />
        <span className="font-display text-sm font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--text)' }}>
          KINETIC
        </span>
        <span
          className="hidden sm:inline font-mono-num text-[10px] tracking-[0.12em]"
          style={{ color: 'var(--text-muted)' }}
        >
          // AIM
        </span>
      </button>

      {/* Mode Switcher */}
      <nav className="flex items-center h-full">
        {NAV_ITEMS.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectMode(item.id)}
              className="relative flex h-full items-center gap-1.5 px-3 sm:px-4 text-[11px] font-medium tracking-[0.1em] uppercase transition-colors cursor-pointer outline-none"
              style={{
                color: active ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              {item.icon}
              <span className="hidden md:inline">{item.label}</span>
              <span className="md:hidden">{item.short}</span>
              {active && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px]"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right Utilities: Theme Switch, Studio, History, Audio */}
      <div className="flex items-center gap-1.5">
        {/* Quick Built-in Theme Toggle */}
        <div
          className="hidden sm:flex items-center border"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={() => selectTheme('monochrome')}
            className="px-2 py-1 text-[10px] font-mono-num font-semibold tracking-wider uppercase cursor-pointer transition-colors"
            style={{
              backgroundColor: activeTheme.id === 'monochrome' ? 'var(--primary)' : 'transparent',
              color: activeTheme.id === 'monochrome' ? 'var(--bg)' : 'var(--text-muted)',
            }}
            title="Pure Monochrome Theme"
          >
            MONO
          </button>
          <button
            type="button"
            onClick={() => selectTheme('neon')}
            className="px-2 py-1 text-[10px] font-mono-num font-semibold tracking-wider uppercase cursor-pointer transition-colors"
            style={{
              backgroundColor: activeTheme.id === 'neon' ? 'var(--primary)' : 'transparent',
              color: activeTheme.id === 'neon' ? 'var(--bg)' : 'var(--text-muted)',
            }}
            title="Cyber Neon Theme"
          >
            NEON
          </button>
        </div>

        {/* Custom Theme Studio */}
        <button
          type="button"
          onClick={() => setStudioOpen(!studioOpen)}
          className="flex h-7 items-center gap-1.5 border px-2.5 text-[10px] font-mono-num font-semibold tracking-wider uppercase cursor-pointer transition-colors"
          style={{
            borderColor: studioOpen ? 'var(--accent)' : 'var(--border)',
            backgroundColor: studioOpen ? 'var(--surface-elevated)' : 'transparent',
            color: studioOpen ? 'var(--text)' : 'var(--text-muted)',
          }}
          title="Open Theme Studio"
        >
          <Palette size={12} />
          <span className="hidden lg:inline">Theme</span>
        </button>

        {/* Session History */}
        <button
          type="button"
          onClick={onOpenHistory}
          className="flex h-7 w-7 items-center justify-center border cursor-pointer transition-colors"
          style={{
            borderColor: 'var(--border)',
            color: 'var(--text-muted)',
          }}
          title="Session History & Personal Bests"
        >
          <History size={13} />
        </button>

        {/* Audio Mute / Volume */}
        <div className="relative" ref={audioRef}>
          <button
            type="button"
            onClick={() => setAudioMenuOpen((v) => !v)}
            onDoubleClick={() => onChangeAudio({ ...audio, muted: !audio.muted })}
            className="flex h-7 w-7 items-center justify-center border cursor-pointer transition-colors"
            style={{
              borderColor: audioMenuOpen ? 'var(--accent)' : 'var(--border)',
              color: audio.muted ? 'var(--danger)' : 'var(--text-muted)',
            }}
            title={audio.muted ? 'Audio Muted (click for controls)' : 'Audio Settings'}
          >
            {audio.muted || audio.volume <= 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>

          {audioMenuOpen && (
            <div
              className="absolute right-0 top-9 w-48 border p-3 z-50"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono-num uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Master Audio
                </span>
                <button
                  type="button"
                  onClick={() => onChangeAudio({ ...audio, muted: !audio.muted })}
                  className="text-[10px] font-mono-num font-semibold uppercase px-1.5 py-0.5 border cursor-pointer"
                  style={{
                    borderColor: audio.muted ? 'var(--danger)' : 'var(--border)',
                    color: audio.muted ? 'var(--danger)' : 'var(--text)',
                  }}
                >
                  {audio.muted ? 'Muted' : 'Live'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={audio.muted ? 0 : Math.round(audio.volume * 100)}
                  onChange={(e) => {
                    const vol = Number(e.target.value) / 100;
                    onChangeAudio({ muted: vol === 0, volume: vol });
                  }}
                  className="kinetic-slider w-full"
                />
                <span className="font-mono-num text-[10px] w-7 text-right" style={{ color: 'var(--text)' }}>
                  {audio.muted ? '0%' : `${Math.round(audio.volume * 100)}%`}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
