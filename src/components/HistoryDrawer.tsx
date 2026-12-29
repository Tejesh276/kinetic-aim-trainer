import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { SessionRecord } from '../types/game';

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  history: SessionRecord[];
  onClear: () => void;
}

type FilterMode = 'all' | 'aim-practice' | 'aim-click' | 'cursor-snake';

function formatTimeAgo(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  open,
  onClose,
  history,
  onClear,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');

  if (!open) return null;

  const filtered =
    filter === 'all' ? history : history.filter((item) => item.mode === filter);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-black/40" onClick={onClose} />
      <aside
        className="animate-slide-in flex h-full w-full max-w-md flex-col border-l"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <div className="font-mono-num text-[10px] tracking-[0.16em] uppercase" style={{ color: 'var(--accent)' }}>
              Local Storage
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight" style={{ color: 'var(--text)' }}>
              Session History
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="flex h-8 items-center gap-1 border px-2 font-mono-num text-[10px] uppercase cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                title="Clear all history"
              >
                <Trash2 size={11} />
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center border cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Filter tabs */}
        <div className="flex border-b px-3" style={{ borderColor: 'var(--border)' }}>
          {[
            { id: 'all', label: 'All' },
            { id: 'aim-practice', label: 'Practice' },
            { id: 'aim-click', label: 'Click' },
            { id: 'cursor-snake', label: 'Snake' },
          ].map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as FilterMode)}
                className="relative px-3 py-2.5 font-mono-num text-[10px] tracking-[0.1em] uppercase cursor-pointer"
                style={{ color: active ? 'var(--text)' : 'var(--text-muted)' }}
              >
                {tab.label}
                {active && (
                  <span
                    className="absolute bottom-0 left-0 right-0 h-[2px]"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Entries */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2">
          {filtered.length === 0 ? (
            <div className="flex h-40 items-center justify-center font-mono-num text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              No sessions recorded yet
            </div>
          ) : (
            filtered.map((rec, idx) => (
              <div
                key={`${rec.timestamp}-${idx}`}
                className="border p-3 flex flex-col gap-1.5"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: 'var(--surface-elevated)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-mono-num text-[10px] font-semibold tracking-wider uppercase"
                      style={{ color: 'var(--accent)' }}
                    >
                      {rec.mode === 'aim-practice'
                        ? 'Aim Practice'
                        : rec.mode === 'aim-click'
                          ? 'Aim Click'
                          : 'Cursor Snake'}
                    </span>
                    {rec.isNewBest && (
                      <span
                        className="px-1.5 py-0.5 font-mono-num text-[9px] font-bold uppercase"
                        style={{
                          backgroundColor: 'var(--perfect)',
                          color: '#000000',
                        }}
                      >
                        PB
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {formatTimeAgo(rec.timestamp)}
                  </span>
                </div>

                {rec.mode === 'aim-practice' && (
                  <div className="flex items-baseline justify-between font-mono-num">
                    <span className="text-lg font-bold" style={{ color: 'var(--text)' }}>
                      {rec.score} <span className="text-[10px] font-normal" style={{ color: 'var(--text-muted)' }}>HITS</span>
                    </span>
                    <div className="flex gap-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span>{rec.avgHps.toFixed(2)}/s</span>
                      <span>{rec.avgTimeMs}ms</span>
                      <span className="uppercase">{rec.duration}s {rec.dotSize}</span>
                    </div>
                  </div>
                )}

                {rec.mode === 'aim-click' && (
                  <div className="flex items-baseline justify-between font-mono-num">
                    <span className="text-lg font-bold" style={{ color: 'var(--text)' }}>
                      {rec.accuracyPct.toFixed(1)}%{' '}
                      <span className="text-[10px] font-normal" style={{ color: 'var(--text-muted)' }}>ACC</span>
                    </span>
                    <div className="flex gap-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span>{rec.avgOffsetMs > 0 ? `+${rec.avgOffsetMs}` : rec.avgOffsetMs}ms</span>
                      <span>{rec.perfectCount}P</span>
                      <span className="uppercase">{rec.speed}</span>
                    </div>
                  </div>
                )}

                {rec.mode === 'cursor-snake' && (
                  <div className="flex items-baseline justify-between font-mono-num">
                    <span className="text-lg font-bold" style={{ color: 'var(--text)' }}>
                      {rec.score}{' '}
                      <span className="text-[10px] font-normal" style={{ color: 'var(--text-muted)' }}>PTS</span>
                    </span>
                    <div className="flex gap-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span>{rec.survivalTimeSec.toFixed(1)}s</span>
                      <span>LVL {rec.maxLevel}</span>
                      <span>{rec.orbsCollected} ORBS</span>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
