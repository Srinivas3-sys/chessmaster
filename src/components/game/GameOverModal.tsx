import React from 'react';
import { ShieldCheck, RotateCcw, Plus, X, Trophy } from 'lucide-react';
import type { BotProfile, GameResult, PieceColor } from '../../types/chess';

interface GameOverModalProps {
  result: GameResult;
  playerName: string;
  playerRating: number;
  playerColor: PieceColor;
  bot: BotProfile;
  onGameReview: () => void;
  onRematch: () => void;
  onNewGame: () => void;
  onClose: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  result,
  playerName,
  playerRating,
  playerColor,
  bot,
  onGameReview,
  onRematch,
  onNewGame,
  onClose,
}) => {
  const playerWon = result.winner === playerColor;
  const isDraw = result.winner === 'draw';

  const headerBg = playerWon
    ? 'bg-[#81B64C]'
    : isDraw
      ? 'bg-[#6F6B66]'
      : 'bg-[#46423D]';

  const whiteScore = result.winner === 'w' ? '1' : isDraw ? '½' : '0';
  const blackScore = result.winner === 'b' ? '1' : isDraw ? '½' : '0';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Game Over"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#262421] shadow-2xl border border-[#3A3733] overflow-hidden cm-animate-in">
        {/* Top Result Banner */}
        <div className={`relative px-6 py-5 text-center ${headerBg}`}>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 rounded-lg p-1.5 text-white/80 hover:bg-black/20 hover:text-white cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/20">
            <Trophy className="h-6 w-6 text-white" />
          </div>
          <h2 className="text-xl font-extrabold text-white">{result.label}</h2>
          <p className="mt-0.5 text-xs font-semibold text-white/85">{result.sublabel}</p>
        </div>

        {/* Players Matchup */}
        <div className="p-5 space-y-5">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1F1D1A] p-3.5 border border-[#3A3733]/70">
            <div className="flex flex-col items-center flex-1 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#81B64C]/20 text-lg font-extrabold text-[#A3D160] ring-1 ring-[#81B64C]/40">
                {playerName.slice(0, 1).toUpperCase()}
              </div>
              <span className="mt-1.5 text-xs font-bold text-white truncate max-w-[100px]">
                {playerName}
              </span>
              <span className="text-[11px] text-[#BABABA] tabular-nums">{playerRating}</span>
            </div>

            <div className="text-xl font-extrabold text-white tabular-nums px-2">
              {playerColor === 'w' ? `${whiteScore} - ${blackScore}` : `${blackScore} - ${whiteScore}`}
            </div>

            <div className="flex flex-col items-center flex-1 text-center">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-lg text-xl shadow-inner"
                style={{ backgroundColor: bot.avatarBg }}
              >
                {bot.avatarEmoji}
              </div>
              <span className="mt-1.5 text-xs font-bold text-white truncate max-w-[100px]">
                {bot.name}
              </span>
              <span className="text-[11px] text-[#BABABA] tabular-nums">{bot.rating}</span>
            </div>
          </div>

          {/* Primary CTA: Game Review */}
          <button
            type="button"
            onClick={onGameReview}
            className="cm-btn-green w-full py-3.5 text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="h-5 w-5" />
            <span>Game Review</span>
          </button>

          {/* Secondary Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRematch}
              className="cm-btn-dark py-2.5 text-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Rematch</span>
            </button>
            <button
              type="button"
              onClick={onNewGame}
              className="cm-btn-dark py-2.5 text-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>New Game</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
