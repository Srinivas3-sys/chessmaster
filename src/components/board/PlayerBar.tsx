import React from 'react';
import { defaultPieces } from 'react-chessboard';
import { Clock } from 'lucide-react';
import { formatClock } from '../../utils/chessHelpers';

interface PlayerBarProps {
  name: string;
  title?: string;
  rating: number;
  flag?: string;
  avatarEmoji?: string;
  avatarBg?: string;
  capturedPieces: string[];
  materialAdvantage: number;
  clockSeconds?: number;
  hasClock: boolean;
  isActiveTurn: boolean;
  isThinking?: boolean;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  name,
  title,
  rating,
  flag,
  avatarEmoji = '♟️',
  avatarBg = '#4B7B3F',
  capturedPieces,
  materialAdvantage,
  clockSeconds = 0,
  hasClock,
  isActiveTurn,
  isThinking = false,
}) => {
  const isLowTime = hasClock && clockSeconds > 0 && clockSeconds <= 20;

  return (
    <div className="flex items-center justify-between gap-2 py-1.5 px-1 select-none">
      {/* Left: Avatar + Identity + Captured Pieces */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-lg shadow-inner ring-1 ring-black/30"
          style={{ backgroundColor: avatarBg }}
        >
          <span>{avatarEmoji}</span>
          {isThinking && (
            <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#A3D160] opacity-75" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[#81B64C] border-2 border-[#312E2B]" />
            </span>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {title && (
              <span className="rounded bg-[#7C2D2D] px-1 py-0.2 text-[10px] font-extrabold text-white tracking-wide">
                {title}
              </span>
            )}
            <span className="text-sm font-bold text-white truncate">{name}</span>
            <span className="text-xs font-semibold text-[#BABABA] tabular-nums">({rating})</span>
            {flag && <span className="text-sm leading-none">{flag}</span>}
          </div>

          {/* Captured pieces + material difference */}
          <div className="mt-0.5 flex items-center gap-1 min-h-[16px]">
            <div className="flex items-center -space-x-1">
              {capturedPieces.slice(0, 12).map((pieceCode, idx) => {
                const PieceSvg = defaultPieces[pieceCode];
                if (!PieceSvg) return null;
                return (
                  <div key={`${pieceCode}-${idx}`} className="h-4 w-4 shrink-0">
                    <PieceSvg svgStyle={{ width: '100%', height: '100%' }} />
                  </div>
                );
              })}
            </div>
            {materialAdvantage > 0 && (
              <span className="ml-1 text-[11px] font-bold text-[#BABABA] tabular-nums">
                +{materialAdvantage}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right: Chess.com-style Clock */}
      {hasClock ? (
        <div
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-lg sm:text-xl font-extrabold tabular-nums transition-colors duration-150 shrink-0 ${
            isActiveTurn
              ? isLowTime
                ? 'bg-[#D94A4A] text-white shadow-md'
                : 'bg-white text-[#1E1C19] shadow-md'
              : 'bg-[#262421] text-[#8E8B86] border border-[#3A3733]/60'
          }`}
        >
          <Clock className={`h-4 w-4 ${isActiveTurn ? 'opacity-80' : 'opacity-40'}`} />
          <span>{formatClock(clockSeconds)}</span>
        </div>
      ) : (
        <div className="rounded-md bg-[#262421] px-2.5 py-1 text-xs font-semibold text-[#8E8B86] border border-[#3A3733]/50">
          {isActiveTurn ? 'Turn' : 'Waiting'}
        </div>
      )}
    </div>
  );
};
