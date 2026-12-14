import { useState, useEffect } from 'react';
import type { NavSection, UserSettings } from './types/chess';
import { loadLastActivity, loadSavedGames, loadSettings, saveSettings } from './services/storage';
import { soundEngine } from './utils/sound';
import { Sidebar } from './components/layout/Sidebar';
import { HomePage } from './pages/HomePage';
import { PlayPage } from './pages/PlayPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { OpeningsPage } from './pages/OpeningsPage';
import { LearnPage } from './pages/LearnPage';
import { ProgressPage } from './pages/ProgressPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { GameReviewPage } from './pages/GameReviewPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [reviewGameId, setReviewGameId] = useState<string | null>(null);

  useEffect(() => {
    soundEngine.setEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  const handleUpdateSettings = (partial: Partial<UserSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  };

  const savedGames = loadSavedGames();
  const lastActivity = loadLastActivity();

  return (
    <div className="flex min-h-screen w-full bg-[#312E2B] text-white">
      <Sidebar
        activeSection={activeSection}
        onNavigate={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        playerName={settings.playerName}
        playerRating={settings.playerRating}
      />

      <main className="flex-1 min-w-0">
        {activeSection === 'home' && (
          <HomePage
            boardTheme={settings.boardTheme}
            onNavigate={setActiveSection}
            lastActivity={lastActivity}
            gamesPlayedCount={savedGames.length}
          />
        )}

        {activeSection === 'play' && (
          <PlayPage
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onNavigate={setActiveSection}
            onOpenReviewForGame={(id) => {
              setReviewGameId(id);
              setActiveSection('review');
            }}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsPage settings={settings} onUpdateSettings={handleUpdateSettings} />
        )}

        {activeSection === 'review' && (
          <GameReviewPage
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            initialGameId={reviewGameId}
          />
        )}

        {activeSection === 'puzzles' && (
          <PuzzlesPage
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
          />
        )}

        {activeSection === 'openings' && (
          <OpeningsPage settings={settings} />
        )}

        {activeSection === 'learn' && (
          <LearnPage settings={settings} />
        )}

        {activeSection === 'progress' && (
          <ProgressPage settings={settings} onNavigate={setActiveSection} />
        )}

        {activeSection === 'analysis' && (
          <AnalysisPage
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onOpenReviewForGame={(id) => {
              setReviewGameId(id);
              setActiveSection('review');
            }}
          />
        )}
      </main>
    </div>
  );
}

export default App;
