import React from 'react';
import { Play, Shuffle } from 'lucide-react';
import type { BotProfile, PieceColor, TimeControl } from '../../types/chess';
import { BOTS, TIME_CONTROLS } from '../../data/bots';

export type ColorChoice = PieceColor | 'random';

interface NewGameTabProps {
  selectedBot: BotProfile;
  onSelectBot: (bot: BotProfile) => void;
  colorChoice: ColorChoice;
  onSelectColor: (choice: ColorChoice) => void;
  selectedTimeControl: TimeControl;
  onSelectTimeControl: (tc: TimeControl) => void;
  onStartGame: () => void;
  isGameActive: boolean;
}

export const NewGameTab: React.FC<NewGameTabProps> = ({
  selectedBot,
  onSelectBot,
  colorChoice,
  onSelectColor,
  selectedTimeControl,
  onSelectTimeControl,
  onStartGame,
  isGameActive,
}) => {
  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* Choose Opponent Bot */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
              Choose Opponent
            </span>
            <span className="text-xs font-semibold text-[#81B64C]">
              {selectedBot.category} • {selectedBot.rating}
            </span>
          </div>

          <div className="space-y-2">
            {BOTS.map((bot) => {
              const selected = bot.id === selectedBot.id;
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => onSelectBot(bot)}
                  className={`flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition-all cursor-pointer border ${
                    selected
                      ? 'bg-[#3C3A37] border-[#81B64C] shadow-md'
                      : 'bg-[#1F1D1A] border-[#3A3733]/60 hover:bg-[#32302C]'
                  }`}
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl shadow-inner"
                    style={{ backgroundColor: bot.avatarBg }}
                  >
                    {bot.avatarEmoji}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      {bot.title && (
                        <span className="rounded bg-[#7C2D2D] px-1 text-[10px] font-extrabold text-white">
                          {bot.title}
                        </span>
                      )}
                      <span className="text-sm font-bold text-white truncate">{bot.name}</span>
                      <span className="text-xs font-bold text-[#BABABA] tabular-nums">
                        ({bot.rating})
                      </span>
                      <span className="text-xs">{bot.flag}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#BABABA] line-clamp-1">
                      {bot.tagline}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Play As Color */}
        <div>
          <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#BABABA]">
            Play As
          </span>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'w' as ColorChoice, label: 'White', icon: '♔' },
              { id: 'random' as ColorChoice, label: 'Random', icon: 'shuffle' },
              { id: 'b' as ColorChoice, label: 'Black', icon: '♚' },
            ].map((opt) => {
              const active = colorChoice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectColor(opt.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#3C3A37] text-white border-[#81B64C]'
                      : 'bg-[#1F1D1A] text-[#BABABA] border-[#3A3733]/60 hover:bg-[#32302C] hover:text-white'
                  }`}
                >
                  {opt.icon === 'shuffle' ? (
                    <Shuffle className="h-3.5 w-3.5" />
                  ) : (
                    <span className="text-base leading-none">{opt.icon}</span>
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Time Control */}
        <div>
          <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#BABABA]">
            Time Control
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {TIME_CONTROLS.map((tc) => {
              const active = tc.id === selectedTimeControl.id;
              return (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => onSelectTimeControl(tc)}
                  className={`rounded-lg px-2 py-2 text-xs font-bold transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#3C3A37] text-white border-[#81B64C]'
                      : 'bg-[#1F1D1A] text-[#BABABA] border-[#3A3733]/60 hover:bg-[#32302C] hover:text-white'
                  }`}
                >
                  {tc.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Start Game Sticky Footer */}
      <div className="p-3.5 border-t border-[#3A3733]/70 bg-[#262421]">
        <button
          type="button"
          onClick={onStartGame}
          className="cm-btn-green w-full py-3 text-base flex items-center justify-center gap-2 cursor-pointer"
        >
          <Play className="h-5 w-5 fill-current" />
          <span>{isGameActive ? 'Start New Game' : 'Play'}</span>
        </button>
      </div>
    </div>
  );
};
