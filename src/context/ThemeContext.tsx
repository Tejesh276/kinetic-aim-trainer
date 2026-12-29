import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StorageService } from '../core/StorageService';
import { hexLuminance, shiftHex } from '../core/canvasUtils';
import type { ThemePalette } from '../types/game';

export const MONOCHROME_THEME: ThemePalette = {
  id: 'monochrome',
  name: 'Pure Monochrome',
  isBuiltin: true,
  bg: '#000000',
  surface: '#0A0A0A',
  surfaceElevated: '#121212',
  border: '#222222',
  text: '#FFFFFF',
  textMuted: '#888888',
  primary: '#FFFFFF',
  accent: '#FF2E4C',
  secondary: '#FFFFFF',
  earlyColor: '#FFB800',
  lateColor: '#FF2E4C',
  perfectColor: '#00E599',
  dangerColor: '#FF2E4C',
  glowIntensity: 18,
  cursorTrail: true,
  showGrid: false,
};

export const NEON_THEME: ThemePalette = {
  id: 'neon',
  name: 'Cyber Neon',
  isBuiltin: true,
  bg: '#05050A',
  surface: '#0B0B14',
  surfaceElevated: '#121222',
  border: '#1E243B',
  text: '#F2F7FF',
  textMuted: '#7E8AA8',
  primary: '#00F0FF',
  accent: '#FF00E5',
  secondary: '#39FF14',
  earlyColor: '#FFE600',
  lateColor: '#FF2A6D',
  perfectColor: '#39FF14',
  dangerColor: '#FF0055',
  glowIntensity: 78,
  cursorTrail: true,
  showGrid: true,
};

export const DEFAULT_CUSTOM_DRAFT: CustomThemeDraft = {
  name: 'Custom Preset',
  bg: '#06080D',
  primary: '#E6F1FF',
  accent: '#00D4FF',
  glowIntensity: 45,
  cursorTrail: true,
  showGrid: false,
};

export interface CustomThemeDraft {
  name: string;
  bg: string;
  primary: string;
  accent: string;
  glowIntensity: number;
  cursorTrail: boolean;
  showGrid: boolean;
}

export function buildCustomPalette(draft: CustomThemeDraft, id = 'custom-preview'): ThemePalette {
  const isLightBg = hexLuminance(draft.bg) > 0.58;
  const surface = isLightBg ? shiftHex(draft.bg, -14) : shiftHex(draft.bg, 12);
  const surfaceElevated = isLightBg ? shiftHex(draft.bg, -26) : shiftHex(draft.bg, 22);
  const border = isLightBg ? shiftHex(draft.bg, -48) : shiftHex(draft.bg, 38);
  return {
    id,
    name: draft.name.trim() || 'Custom Theme',
    isBuiltin: false,
    bg: draft.bg,
    surface,
    surfaceElevated,
    border,
    text: isLightBg ? '#0A0A0D' : '#F5F7FA',
    textMuted: isLightBg ? '#555A66' : '#8A919E',
    primary: draft.primary,
    accent: draft.accent,
    secondary: draft.accent,
    earlyColor: isLightBg ? '#D97706' : '#FFB800',
    lateColor: isLightBg ? '#DC2626' : '#FF3B5C',
    perfectColor: isLightBg ? '#059669' : '#00E599',
    dangerColor: isLightBg ? '#DC2626' : '#FF2E4C',
    glowIntensity: draft.glowIntensity,
    cursorTrail: draft.cursorTrail,
    showGrid: draft.showGrid,
  };
}

interface ThemeContextValue {
  activeTheme: ThemePalette;
  /** Mutable ref pointing at the latest theme for zero-overhead reads inside rAF canvas loops */
  themeRef: React.MutableRefObject<ThemePalette>;
  customThemes: ThemePalette[];
  studioOpen: boolean;
  setStudioOpen: (open: boolean) => void;
  draft: CustomThemeDraft;
  updateDraft: (patch: Partial<CustomThemeDraft>) => void;
  previewingDraft: boolean;
  setPreviewingDraft: (preview: boolean) => void;
  selectTheme: (id: string) => void;
  saveCustomTheme: (draftOverride?: CustomThemeDraft) => ThemePalette;
  deleteCustomTheme: (id: string) => void;
  loadDraftFromActive: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyCssVars(theme: ThemePalette): void {
  const root = document.documentElement;
  root.style.setProperty('--bg', theme.bg);
  root.style.setProperty('--surface', theme.surface);
  root.style.setProperty('--surface-elevated', theme.surfaceElevated);
  root.style.setProperty('--border', theme.border);
  root.style.setProperty('--text', theme.text);
  root.style.setProperty('--text-muted', theme.textMuted);
  root.style.setProperty('--primary', theme.primary);
  root.style.setProperty('--accent', theme.accent);
  root.style.setProperty('--secondary', theme.secondary);
  root.style.setProperty('--early', theme.earlyColor);
  root.style.setProperty('--late', theme.lateColor);
  root.style.setProperty('--perfect', theme.perfectColor);
  root.style.setProperty('--danger', theme.dangerColor);
  root.style.setProperty('--glow-strength', `${theme.glowIntensity / 100}`);
  const isLight = hexLuminance(theme.bg) > 0.58;
  root.style.colorScheme = isLight ? 'light' : 'dark';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [customThemes, setCustomThemes] = useState<ThemePalette[]>(() =>
    StorageService.getCustomThemes()
  );
  const [activeId, setActiveId] = useState<string>(() => StorageService.getActiveThemeId());
  const [studioOpen, setStudioOpenState] = useState(false);
  const [previewingDraft, setPreviewingDraft] = useState(false);
  const [draft, setDraft] = useState<CustomThemeDraft>(DEFAULT_CUSTOM_DRAFT);

  const resolvedSavedTheme = useMemo<ThemePalette>(() => {
    if (activeId === 'monochrome') return MONOCHROME_THEME;
    if (activeId === 'neon') return NEON_THEME;
    const found = customThemes.find((t) => t.id === activeId);
    return found ?? MONOCHROME_THEME;
  }, [activeId, customThemes]);

  const activeTheme = useMemo<ThemePalette>(() => {
    if (studioOpen && previewingDraft) {
      return buildCustomPalette(draft, 'custom-preview');
    }
    return resolvedSavedTheme;
  }, [studioOpen, previewingDraft, draft, resolvedSavedTheme]);

  const themeRef = useRef<ThemePalette>(activeTheme);
  themeRef.current = activeTheme;

  useEffect(() => {
    applyCssVars(activeTheme);
  }, [activeTheme]);

  const selectTheme = useCallback((id: string) => {
    setPreviewingDraft(false);
    setActiveId(id);
    StorageService.setActiveThemeId(id);
  }, []);

  const updateDraft = useCallback((patch: Partial<CustomThemeDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setPreviewingDraft(true);
  }, []);

  const loadDraftFromActive = useCallback(() => {
    setDraft({
      name: resolvedSavedTheme.isBuiltin ? 'Custom Preset' : resolvedSavedTheme.name,
      bg: resolvedSavedTheme.bg,
      primary: resolvedSavedTheme.primary,
      accent: resolvedSavedTheme.accent,
      glowIntensity: resolvedSavedTheme.glowIntensity,
      cursorTrail: resolvedSavedTheme.cursorTrail,
      showGrid: resolvedSavedTheme.showGrid,
    });
  }, [resolvedSavedTheme]);

  const setStudioOpen = useCallback(
    (open: boolean) => {
      if (open) {
        loadDraftFromActive();
        setPreviewingDraft(false);
      } else {
        setPreviewingDraft(false);
      }
      setStudioOpenState(open);
    },
    [loadDraftFromActive]
  );

  const saveCustomTheme = useCallback(
    (draftOverride?: CustomThemeDraft) => {
      const source = draftOverride ?? draft;
      const id = `custom-${Date.now()}`;
      const created = buildCustomPalette(source, id);
      setCustomThemes((prev) => {
        const next = [created, ...prev].slice(0, 12);
        StorageService.saveCustomThemes(next);
        return next;
      });
      setPreviewingDraft(false);
      setActiveId(id);
      StorageService.setActiveThemeId(id);
      return created;
    },
    [draft]
  );

  const deleteCustomTheme = useCallback(
    (id: string) => {
      setCustomThemes((prev) => {
        const next = prev.filter((t) => t.id !== id);
        StorageService.saveCustomThemes(next);
        return next;
      });
      if (activeId === id) {
        setActiveId('monochrome');
        StorageService.setActiveThemeId('monochrome');
      }
    },
    [activeId]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      activeTheme,
      themeRef,
      customThemes,
      studioOpen,
      setStudioOpen,
      draft,
      updateDraft,
      previewingDraft,
      setPreviewingDraft,
      selectTheme,
      saveCustomTheme,
      deleteCustomTheme,
      loadDraftFromActive,
    }),
    [
      activeTheme,
      customThemes,
      studioOpen,
      setStudioOpen,
      draft,
      updateDraft,
      previewingDraft,
      selectTheme,
      saveCustomTheme,
      deleteCustomTheme,
      loadDraftFromActive,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
