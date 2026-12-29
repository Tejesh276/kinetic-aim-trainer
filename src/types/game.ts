export type GameMode = 'home' | 'aim-practice' | 'aim-click' | 'cursor-snake';

export type GamePhase = 'ready' | 'playing' | 'paused' | 'ended';

export type ThemeId = 'monochrome' | 'neon' | 'custom' | string;

export interface ThemePalette {
  id: ThemeId;
  name: string;
  isBuiltin?: boolean;
  bg: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  accent: string;
  secondary: string;
  earlyColor: string;
  lateColor: string;
  perfectColor: string;
  dangerColor: string;
  glowIntensity: number; // 0 to 100
  cursorTrail: boolean;
  showGrid: boolean;
}

export type DotSize = 'small' | 'medium' | 'large';

export interface AimPracticeConfig {
  duration: number; // seconds
  dotSize: DotSize;
}

export interface AimPracticeResult {
  mode: 'aim-practice';
  score: number;
  duration: number;
  dotSize: DotSize;
  avgHps: number;
  avgTimeMs: number;
  bestTimeMs: number;
  isNewBest: boolean;
  splits: number[]; // per-hit times in ms (capped for chart)
  timestamp: number;
}

export type ClickEndMode = 'rounds' | 'timer';
export type ShrinkSpeed = 'normal' | 'fast' | 'pro';

export interface AimClickConfig {
  endMode: ClickEndMode;
  rounds: number; // 10, 20, 30
  duration: number; // seconds for timer mode
  speed: ShrinkSpeed;
}

export type ClickRating = 'perfect' | 'early' | 'late' | 'miss';

export interface ClickEvent {
  deltaMs: number; // negative = early, positive = late
  rating: ClickRating;
  timestamp: number;
}

export interface AimClickResult {
  mode: 'aim-click';
  endMode: ClickEndMode;
  targetCount: number;
  speed: ShrinkSpeed;
  totalClicks: number;
  perfectCount: number;
  earlyCount: number;
  lateCount: number;
  missCount: number;
  avgOffsetMs: number; // mean signed offset
  avgAbsOffsetMs: number; // mean absolute offset
  earlyBiasPct: number;
  lateBiasPct: number;
  bestStreak: number;
  accuracyPct: number;
  isNewBest: boolean;
  clicks: ClickEvent[];
  timestamp: number;
}

export interface CursorSnakeResult {
  mode: 'cursor-snake';
  score: number;
  survivalTimeSec: number;
  maxLevel: number;
  maxSpeedMultiplier: number;
  orbsCollected: number;
  maxCombo: number;
  nearMisses: number;
  isNewBest: boolean;
  timestamp: number;
}

export type SessionRecord = AimPracticeResult | AimClickResult | CursorSnakeResult;

export interface AudioSettings {
  muted: boolean;
  volume: number; // 0 to 1
}

export interface PersonalBests {
  aimPractice: Record<string, number>; // key: `${duration}_${dotSize}` -> score
  aimClick: Record<string, number>; // key: `${endMode}_${target}_${speed}` -> accuracyPct
  cursorSnake: number; // best score
  cursorSnakeTime: number; // best survival time sec
}
