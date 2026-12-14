import React, { useEffect, useRef } from 'react';
import { BookOpen } from 'lucide-react';
import type { MoveClassification, PlayedMove } from '../../types/chess';

interface MovesTabProps {
  moves: PlayedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
  openingEco: string;
  openingName: string;
  statusMessage?: string;
}

const MINI_BADGE: Partial<Record<MoveClassification, { text: string; color: string }>> = {
  brilliant: { text: '!!', color: '#1BADA6' },
  great: { text: '!', color: '#5B8BBF' },
  best: { text: '★', color: '#81B64C' },
  excellent: { text: '✓', color: '#96BC4B' },
  good: { text: '✓', color: '#7FA650' },
  book: { text: '📖', color: '#A88865' },
  inaccuracy: { text: '?!', color: '#F7C631' },
  mistake: { text: '?', color: '#E6912C' },
  miss: { text: '✕', color: '#E06C50' },
  blunder: { text: '??', color: '#CA3431' },
};

export const MovesTab: React.FC<MovesTabProps> = ({
  moves,
  currentPly,
  onSelectPly,
  openingEco,
  openingName,
  statusMessage,
}) => {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [currentPly]);

  // Group moves into pairs [whiteMove, blackMove?]
  const rows: { moveNumber: number; white?: PlayedMove; black?: PlayedMove }[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: moves[i],
      black: moves[i + 1],
    });
  }

  return (
    <div className="flex flex-col h-full">
      {/* Opening Name Banner */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#3A3733]/70 bg-[#1F1D1A]">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="h-4 w-4 shrink-0 text-[#81B64C]" />
          <span className="text-xs font-bold text-white truncate" title={openingName}>
            {openingName}
          </span>
        </div>
        <span className="rounded bg-[#3C3A37] px-1.5 py-0.5 text-[10px] font-bold text-[#BABABA] shrink-0">
          {openingEco}
        </span>
      </div>

      {/* 2-Column Move Table */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4 py-10">
            <p className="text-sm font-semibold text-[#BABABA]">No moves played yet</p>
            <p className="mt-1 text-xs text-[#8E8B86]">
              Make your first move on the board to begin!
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {rows.map((row) => (
              <div
                key={row.moveNumber}
                className={`grid grid-cols-[36px_1fr_1fr] items-center rounded px-1.5 py-0.5 text-[13px] ${
                  row.moveNumber % 2 === 1 ? 'bg-[#2B2926]/55' : ''
                }`}
              >
                <span className="text-xs font-semibold text-[#8E8B86] tabular-nums">
                  {row.moveNumber}.
                </span>

                {row.white ? (
                  <MoveCell
                    move={row.white}
                    isActive={currentPly === row.white.ply}
                    onClick={() => onSelectPly(row.white!.ply)}
                    refProp={currentPly === row.white.ply ? activeRef : undefined}
                  />
                ) : (
                  <span />
                )}

                {row.black ? (
                  <MoveCell
                    move={row.black}
                    isActive={currentPly === row.black.ply}
                    onClick={() => onSelectPly(row.black!.ply)}
                    refProp={currentPly === row.black.ply ? activeRef : undefined}
                  />
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {statusMessage && (
        <div className="px-3.5 py-2 border-t border-[#3A3733]/70 bg-[#1F1D1A] text-xs font-medium text-[#BABABA]">
          {statusMessage}
        </div>
      )}
    </div>
  );
};

interface MoveCellProps {
  move: PlayedMove;
  isActive: boolean;
  onClick: () => void;
  refProp?: React.RefObject<HTMLButtonElement | null>;
}

const MoveCell: React.FC<MoveCellProps> = ({ move, isActive, onClick, refProp }) => {
  const badge = move.classification ? MINI_BADGE[move.classification] : undefined;

  return (
    <button
      ref={refProp}
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded px-2 py-1 text-left font-bold transition-colors cursor-pointer ${
        isActive
          ? 'bg-[#4E4A44] text-white'
          : 'text-[#E2E0DC] hover:bg-[#3C3A37] hover:text-white'
      }`}
    >
      <span className="tabular-nums">{move.san}</span>
      {badge && (
        <span
          className="text-[10px] font-extrabold leading-none"
          style={{ color: badge.color }}
        >
          {badge.text}
        </span>
      )}
    </button>
  );
};
