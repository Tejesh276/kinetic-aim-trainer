import type {
  AudioSettings,
  PersonalBests,
  SessionRecord,
  ThemePalette,
} from '../types/game';

const KEYS = {
  HISTORY: 'kinetic_history_v1',
  BESTS: 'kinetic_bests_v1',
  CUSTOM_THEMES: 'kinetic_custom_themes_v1',
  ACTIVE_THEME_ID: 'kinetic_active_theme_id_v1',
  AUDIO: 'kinetic_audio_v1',
};

const MAX_HISTORY = 120;

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export const StorageService = {
  getHistory(): SessionRecord[] {
    return safeRead<SessionRecord[]>(KEYS.HISTORY, []);
  },

  addSession(record: SessionRecord): void {
    const history = this.getHistory();
    history.unshift(record);
    if (history.length > MAX_HISTORY) {
      history.length = MAX_HISTORY;
    }
    safeWrite(KEYS.HISTORY, history);
  },

  clearHistory(): void {
    safeWrite(KEYS.HISTORY, []);
  },

  getBests(): PersonalBests {
    const data = safeRead<Partial<PersonalBests>>(KEYS.BESTS, {});
    return {
      aimPractice: data.aimPractice ?? {},
      aimClick: data.aimClick ?? {},
      cursorSnake: data.cursorSnake ?? 0,
      cursorSnakeTime: data.cursorSnakeTime ?? 0,
    };
  },

  recordAimPracticeBest(key: string, score: number): boolean {
    const bests = this.getBests();
    const prev = bests.aimPractice[key];
    if (prev === undefined ? score > 0 : score > prev) {
      bests.aimPractice[key] = score;
      safeWrite(KEYS.BESTS, bests);
      return true;
    }
    return false;
  },

  recordAimClickBest(key: string, accuracyPct: number): boolean {
    const bests = this.getBests();
    const prev = bests.aimClick[key];
    if (prev === undefined ? accuracyPct > 0 : accuracyPct > prev) {
      bests.aimClick[key] = accuracyPct;
      safeWrite(KEYS.BESTS, bests);
      return true;
    }
    return false;
  },

  recordCursorSnakeBest(score: number, timeSec: number): boolean {
    const bests = this.getBests();
    let isNew = false;
    if (score > bests.cursorSnake) {
      bests.cursorSnake = score;
      isNew = true;
    }
    if (timeSec > bests.cursorSnakeTime) {
      bests.cursorSnakeTime = timeSec;
    }
    if (isNew || timeSec >= bests.cursorSnakeTime) {
      safeWrite(KEYS.BESTS, bests);
    }
    return isNew;
  },

  getCustomThemes(): ThemePalette[] {
    return safeRead<ThemePalette[]>(KEYS.CUSTOM_THEMES, []);
  },

  saveCustomThemes(themes: ThemePalette[]): void {
    safeWrite(KEYS.CUSTOM_THEMES, themes);
  },

  getActiveThemeId(): string {
    try {
      return window.localStorage.getItem(KEYS.ACTIVE_THEME_ID) || 'monochrome';
    } catch {
      return 'monochrome';
    }
  },

  setActiveThemeId(id: string): void {
    try {
      window.localStorage.setItem(KEYS.ACTIVE_THEME_ID, id);
    } catch {
      // ignore
    }
  },

  getAudioSettings(): AudioSettings {
    return safeRead<AudioSettings>(KEYS.AUDIO, { muted: false, volume: 0.65 });
  },

  saveAudioSettings(settings: AudioSettings): void {
    safeWrite(KEYS.AUDIO, settings);
  },
};
