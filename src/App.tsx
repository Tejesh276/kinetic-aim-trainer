import React, { useCallback, useEffect, useState } from 'react';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AudioEngine } from './core/AudioEngine';
import { StorageService } from './core/StorageService';
import { TopBar } from './components/TopBar';
import { HomeHub } from './components/HomeHub';
import { ThemeStudio } from './components/ThemeStudio';
import { HistoryDrawer } from './components/HistoryDrawer';
import { AimPracticeView } from './components/AimPracticeView';
import { AimClickView } from './components/AimClickView';
import { CursorSnakeView } from './components/CursorSnakeView';
import type {
  AudioSettings,
  GameMode,
  GamePhase,
  PersonalBests,
  SessionRecord,
} from './types/game';

const AppShell: React.FC = () => {
  const { studioOpen, setStudioOpen } = useTheme();
  const [mode, setMode] = useState<GameMode>('home');
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [historyOpen, setHistoryOpen] = useState(false);

  const [audio, setAudio] = useState<AudioSettings>(() => StorageService.getAudioSettings());
  const [history, setHistory] = useState<SessionRecord[]>(() => StorageService.getHistory());
  const [bests, setBests] = useState<PersonalBests>(() => StorageService.getBests());

  useEffect(() => {
    AudioEngine.configure(audio);
    StorageService.saveAudioSettings(audio);
  }, [audio]);

  // Close Theme Studio or History Drawer on Escape before game pause/menu handlers run
  useEffect(() => {
    if (!studioOpen && !historyOpen) return;
    const onEscCapture = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (studioOpen) setStudioOpen(false);
        else if (historyOpen) setHistoryOpen(false);
      }
    };
    window.addEventListener('keydown', onEscCapture, { capture: true });
    return () => window.removeEventListener('keydown', onEscCapture, { capture: true });
  }, [studioOpen, historyOpen, setStudioOpen]);

  const handleSelectMode = useCallback((next: GameMode) => {
    AudioEngine.unlock();
    setMode(next);
    setPhase('ready');
  }, []);

  const handleSessionSaved = useCallback((record: SessionRecord) => {
    setHistory((prev) => [record, ...prev].slice(0, 120));
    setBests(StorageService.getBests());
  }, []);

  const handleClearHistory = useCallback(() => {
    StorageService.clearHistory();
    setHistory([]);
  }, []);

  const isPlayingActive = mode !== 'home' && phase === 'playing';

  return (
    <div className="relative h-screen w-screen overflow-hidden" style={{ backgroundColor: 'var(--bg)' }}>
      <TopBar
        mode={mode}
        onSelectMode={handleSelectMode}
        audio={audio}
        onChangeAudio={setAudio}
        onOpenHistory={() => setHistoryOpen(true)}
        dimmed={isPlayingActive}
      />

      {mode === 'home' && <HomeHub onSelectMode={handleSelectMode} bests={bests} />}

      {mode === 'aim-practice' && (
        <AimPracticeView
          onPhaseChange={setPhase}
          onSessionSaved={handleSessionSaved}
          onBackHome={() => handleSelectMode('home')}
        />
      )}

      {mode === 'aim-click' && (
        <AimClickView
          onPhaseChange={setPhase}
          onSessionSaved={handleSessionSaved}
          onBackHome={() => handleSelectMode('home')}
        />
      )}

      {mode === 'cursor-snake' && (
        <CursorSnakeView
          onPhaseChange={setPhase}
          onSessionSaved={handleSessionSaved}
          onBackHome={() => handleSelectMode('home')}
        />
      )}

      <ThemeStudio />

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        history={history}
        onClear={handleClearHistory}
      />
    </div>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}

export default App;
