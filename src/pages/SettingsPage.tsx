import React from 'react';
import { Volume2, VolumeX, Palette, Bot, User } from 'lucide-react';
import type { BoardThemeId, CoachLevel, CoachProvider, UserSettings } from '../types/chess';
import { BOARD_THEME_LIST } from '../data/boardThemes';

interface SettingsPageProps {
  settings: UserSettings;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ settings, onUpdateSettings }) => {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 pb-24 md:pb-8 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white">Settings</h1>
        <p className="mt-1 text-sm text-[#BABABA]">
          Customize your board appearance, gameplay assists, and free AI Coach provider.
        </p>
      </div>

      {/* Player Profile */}
      <section className="rounded-xl bg-[#262421] p-5 border border-[#3A3733]/70 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-white">
          <User className="h-5 w-5 text-[#81B64C]" />
          <h2>Profile</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
              Display Name
            </span>
            <input
              type="text"
              value={settings.playerName}
              onChange={(e) => onUpdateSettings({ playerName: e.target.value || 'You' })}
              className="mt-1.5 w-full rounded-lg bg-[#1F1D1A] border border-[#3A3733] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
              Starting Rapid Rating
            </span>
            <input
              type="number"
              min={200}
              max={3000}
              value={settings.playerRating}
              onChange={(e) =>
                onUpdateSettings({ playerRating: Math.max(200, Math.min(3000, Number(e.target.value) || 1000)) })
              }
              className="mt-1.5 w-full rounded-lg bg-[#1F1D1A] border border-[#3A3733] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Board Themes */}
      <section className="rounded-xl bg-[#262421] p-5 border border-[#3A3733]/70 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-white">
          <Palette className="h-5 w-5 text-[#81B64C]" />
          <h2>Board Theme</h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {BOARD_THEME_LIST.map((theme) => {
            const active = settings.boardTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onUpdateSettings({ boardTheme: theme.id as BoardThemeId })}
                className={`rounded-xl p-2.5 text-center transition-all cursor-pointer border ${
                  active
                    ? 'bg-[#3C3A37] border-[#81B64C] shadow-md'
                    : 'bg-[#1F1D1A] border-[#3A3733]/70 hover:bg-[#32302C]'
                }`}
              >
                <div className="mx-auto grid grid-cols-2 w-12 h-12 rounded overflow-hidden ring-1 ring-black/40">
                  <div style={{ backgroundColor: theme.lightSquare }} />
                  <div style={{ backgroundColor: theme.darkSquare }} />
                  <div style={{ backgroundColor: theme.darkSquare }} />
                  <div style={{ backgroundColor: theme.lightSquare }} />
                </div>
                <span className="mt-2 block text-xs font-bold text-white">{theme.name}</span>
              </button>
            );
          })}
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {[
            { key: 'showCoordinates' as const, label: 'Show Board Coordinates' },
            { key: 'highlightLegalMoves' as const, label: 'Show Legal Move Dots' },
            { key: 'enablePremoves' as const, label: 'Enable Premoves' },
            { key: 'showEvalBar' as const, label: 'Show Evaluation Bar' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between rounded-lg bg-[#1F1D1A] px-3.5 py-2.5 border border-[#3A3733]/60 cursor-pointer"
            >
              <span className="text-sm font-semibold text-white">{item.label}</span>
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
                className="h-4 w-4 accent-[#81B64C] cursor-pointer"
              />
            </label>
          ))}
        </div>

        <div className="flex items-center justify-between rounded-lg bg-[#1F1D1A] px-3.5 py-2.5 border border-[#3A3733]/60">
          <div className="flex items-center gap-2">
            {settings.soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#81B64C]" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#BABABA]" />
            )}
            <span className="text-sm font-semibold text-white">Board &amp; Game Sounds</span>
          </div>
          <input
            type="checkbox"
            checked={settings.soundEnabled}
            onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
            className="h-4 w-4 accent-[#81B64C] cursor-pointer"
          />
        </div>
      </section>

      {/* AI Coach Settings */}
      <section className="rounded-xl bg-[#262421] p-5 border border-[#3A3733]/70 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-white">
          <Bot className="h-5 w-5 text-[#81B64C]" />
          <h2>AI Coach Configuration</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
              Explanation Level
            </span>
            <select
              value={settings.coachLevel}
              onChange={(e) => onUpdateSettings({ coachLevel: e.target.value as CoachLevel })}
              className="mt-1.5 w-full rounded-lg bg-[#1F1D1A] border border-[#3A3733] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none"
            >
              <option value="beginner">Beginner (Simple &amp; Visual)</option>
              <option value="intermediate">Intermediate (Tactics &amp; Plans)</option>
              <option value="advanced">Advanced (Deep Calculation)</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
              Coach Provider (100% Free)
            </span>
            <select
              value={settings.coachProvider}
              onChange={(e) => onUpdateSettings({ coachProvider: e.target.value as CoachProvider })}
              className="mt-1.5 w-full rounded-lg bg-[#1F1D1A] border border-[#3A3733] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none"
            >
              <option value="gemini">Google Gemini Free Tier (.env key)</option>
              <option value="ollama">Local Ollama (100% Offline)</option>
              <option value="template">Built-in Engine Coach (No API needed)</option>
            </select>
          </label>
        </div>

        {settings.coachProvider === 'ollama' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
                Ollama Endpoint
              </span>
              <input
                type="text"
                value={settings.ollamaUrl}
                onChange={(e) => onUpdateSettings({ ollamaUrl: e.target.value })}
                className="mt-1.5 w-full rounded-lg bg-[#1F1D1A] border border-[#3A3733] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
                Ollama Model
              </span>
              <input
                type="text"
                value={settings.ollamaModel}
                onChange={(e) => onUpdateSettings({ ollamaModel: e.target.value })}
                className="mt-1.5 w-full rounded-lg bg-[#1F1D1A] border border-[#3A3733] px-3 py-2 text-sm text-white focus:border-[#81B64C] focus:outline-none"
              />
            </label>
          </div>
        )}
      </section>
    </div>
  );
};
