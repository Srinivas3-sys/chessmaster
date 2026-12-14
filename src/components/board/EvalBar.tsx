import React from 'react';
import type { PieceColor } from '../../types/chess';
import { formatEvalScore } from '../../utils/chessHelpers';

interface EvalBarProps {
  /** Centipawns from White's perspective */
  cp: number;
  mate?: number;
  orientation: PieceColor;
  visible: boolean;
}

function cpToWhitePercent(cp: number, mate?: number): number {
  if (mate !== undefined) {
    return mate > 0 ? 100 : 0;
  }
  // Smooth sigmoid mapping +-1000cp -> ~5%..95%
  const clamped = Math.max(-1000, Math.min(1000, cp));
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1);
  return Math.max(4, Math.min(96, pct));
}

export const EvalBar: React.FC<EvalBarProps> = ({ cp, mate, orientation, visible }) => {
  if (!visible) return null;

  const whitePct = cpToWhitePercent(cp, mate);
  const label = formatEvalScore(cp, mate);
  const whiteAdvantage = mate !== undefined ? mate > 0 : cp >= 0;

  // If board orientation is white, White fill grows from bottom. If black, White fill grows from top.
  const whiteAtBottom = orientation === 'w';

  return (
    <div
      className="relative flex flex-col w-6 sm:w-7 h-full rounded overflow-hidden bg-[#1D1B19] border border-[#3A3733] select-none shrink-0"
      title={`Engine Evaluation: ${label}`}
      aria-label={`Evaluation ${label}`}
    >
      {whiteAtBottom ? (
        <>
          <div
            className="w-full bg-[#262421] transition-all duration-300 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
          <div
            className="w-full bg-[#F0F0EC] transition-all duration-300 ease-out"
            style={{ height: `${whitePct}%` }}
          />
        </>
      ) : (
        <>
          <div
            className="w-full bg-[#F0F0EC] transition-all duration-300 ease-out"
            style={{ height: `${whitePct}%` }}
          />
          <div
            className="w-full bg-[#262421] transition-all duration-300 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
        </>
      )}

      {/* Score label positioned in the winning side's end */}
      <span
        className={`absolute left-0 right-0 text-center text-[9px] sm:text-[10px] font-extrabold leading-none px-0.5 tabular-nums ${
          whiteAdvantage
            ? whiteAtBottom
              ? 'bottom-1.5 text-[#1E1C19]'
              : 'top-1.5 text-[#1E1C19]'
            : whiteAtBottom
              ? 'top-1.5 text-white'
              : 'bottom-1.5 text-white'
        }`}
      >
        {label}
      </span>
    </div>
  );
};
