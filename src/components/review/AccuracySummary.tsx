import React from 'react';
import type { MoveClassification, PlayedMove } from '../../types/chess';

interface AccuracySummaryProps {
  whiteName: string;
  blackName: string;
  whiteAccuracy?: number;
  blackAccuracy?: number;
  moves: PlayedMove[];
}

const CATEGORIES: {
  key: MoveClassification;
  label: string;
  symbol: string;
  color: string;
  fg: string;
}[] = [
  { key: 'brilliant', label: 'Brilliant', symbol: '!!', color: '#1BADA6', fg: '#FFFFFF' },
  { key: 'great', label: 'Great', symbol: '!', color: '#5B8BBF', fg: '#FFFFFF' },
  { key: 'best', label: 'Best', symbol: '★', color: '#81B64C', fg: '#FFFFFF' },
  { key: 'excellent', label: 'Excellent', symbol: '✓', color: '#96BC4B', fg: '#FFFFFF' },
  { key: 'good', label: 'Good', symbol: '✓', color: '#7FA650', fg: '#FFFFFF' },
  { key: 'book', label: 'Book', symbol: '📖', color: '#A88865', fg: '#FFFFFF' },
  { key: 'inaccuracy', label: 'Inaccuracy', symbol: '?!', color: '#F7C631', fg: '#1E1C19' },
  { key: 'mistake', label: 'Mistake', symbol: '?', color: '#E6912C', fg: '#FFFFFF' },
  { key: 'miss', label: 'Miss', symbol: '✕', color: '#E06C50', fg: '#FFFFFF' },
  { key: 'blunder', label: 'Blunder', symbol: '??', color: '#CA3431', fg: '#FFFFFF' },
];

export const AccuracySummary: React.FC<AccuracySummaryProps> = ({
  whiteName,
  blackName,
  whiteAccuracy,
  blackAccuracy,
  moves,
}) => {
  const counts: Record<MoveClassification, { w: number; b: number }> = {
    brilliant: { w: 0, b: 0 },
    great: { w: 0, b: 0 },
    best: { w: 0, b: 0 },
    excellent: { w: 0, b: 0 },
    good: { w: 0, b: 0 },
    book: { w: 0, b: 0 },
    inaccuracy: { w: 0, b: 0 },
    mistake: { w: 0, b: 0 },
    miss: { w: 0, b: 0 },
    blunder: { w: 0, b: 0 },
  };

  for (const mv of moves) {
    if (mv.classification) {
      counts[mv.classification][mv.color]++;
    }
  }

  return (
    <div className="space-y-2.5">
      {/* Side-by-side Accuracy Cards */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-[#1F1D1A] border border-[#3A3733]/70 overflow-hidden">
          <div className="h-1 bg-[#E9E9E4]" />
          <div className="p-2.5 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#BABABA] truncate">
              {whiteName} (White)
            </div>
            <div className="mt-0.5 text-xl font-extrabold text-white tabular-nums">
              {whiteAccuracy !== undefined ? `${whiteAccuracy.toFixed(1)}%` : '—'}
            </div>
          </div>
        </div>

        <div className="rounded-lg bg-[#1F1D1A] border border-[#3A3733]/70 overflow-hidden">
          <div className="h-1 bg-[#5B8BBF]" />
          <div className="p-2.5 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#BABABA] truncate">
              {blackName} (Black)
            </div>
            <div className="mt-0.5 text-xl font-extrabold text-white tabular-nums">
              {blackAccuracy !== undefined ? `${blackAccuracy.toFixed(1)}%` : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* 10 Move Classification Breakdown */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg bg-[#1F1D1A] border border-[#3A3733]/70 px-3 py-2">
        {CATEGORIES.map((cat) => {
          const wCount = counts[cat.key].w;
          const bCount = counts[cat.key].b;
          return (
            <div key={cat.key} className="flex items-center justify-between text-[11px] py-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-extrabold"
                  style={{ backgroundColor: cat.color, color: cat.fg }}
                >
                  {cat.symbol}
                </span>
                <span className="font-semibold text-[#D6D4D0] truncate">{cat.label}</span>
              </div>
              <div className="flex items-center gap-1.5 font-bold tabular-nums shrink-0">
                <span className="text-white">{wCount}</span>
                <span className="text-[#5C5852]">/</span>
                <span className="text-[#9AAEC9]">{bCount}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
