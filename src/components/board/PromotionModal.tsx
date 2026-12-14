import React from 'react';
import { defaultPieces } from 'react-chessboard';
import { X } from 'lucide-react';
import type { PieceColor } from '../../types/chess';

interface PromotionModalProps {
  color: PieceColor;
  targetSquare: string;
  orientation: PieceColor;
  onSelect: (piece: 'q' | 'n' | 'r' | 'b') => void;
  onCancel: () => void;
}

const PROMO_PIECES: ('q' | 'n' | 'r' | 'b')[] = ['q', 'n', 'r', 'b'];
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export const PromotionModal: React.FC<PromotionModalProps> = ({
  color,
  targetSquare,
  orientation,
  onSelect,
  onCancel,
}) => {
  const file = targetSquare[0] || 'e';
  const fileIndex = FILES.indexOf(file);
  const visualCol = orientation === 'w' ? fileIndex : 7 - fileIndex;
  const isAtTop =
    (orientation === 'w' && targetSquare[1] === '8') ||
    (orientation === 'b' && targetSquare[1] === '1');

  const orderedPieces = isAtTop ? PROMO_PIECES : [...PROMO_PIECES].reverse();

  return (
    <div
      className="absolute inset-0 z-30 bg-black/35"
      onClick={onCancel}
      role="dialog"
      aria-label="Choose promotion piece"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          left: `${visualCol * 12.5}%`,
          width: '12.5%',
          top: isAtTop ? 0 : undefined,
          bottom: isAtTop ? undefined : 0,
        }}
        className="absolute flex flex-col bg-white rounded-md shadow-2xl overflow-hidden ring-2 ring-[#262421] cm-animate-in"
      >
        {!isAtTop && (
          <button
            type="button"
            onClick={onCancel}
            className="flex h-7 items-center justify-center bg-[#EBEBEB] hover:bg-[#DADADA] text-[#444] cursor-pointer"
            title="Cancel promotion"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {orderedPieces.map((piece) => {
          const key = `${color}${piece.toUpperCase()}`;
          const PieceSvg = defaultPieces[key];
          return (
            <button
              key={piece}
              type="button"
              onClick={() => onSelect(piece)}
              className="aspect-square w-full p-1.5 bg-white hover:bg-[#D5E8B9] transition-colors flex items-center justify-center cursor-pointer"
              title={`Promote to ${piece.toUpperCase()}`}
            >
              {PieceSvg && <PieceSvg svgStyle={{ width: '100%', height: '100%' }} />}
            </button>
          );
        })}

        {isAtTop && (
          <button
            type="button"
            onClick={onCancel}
            className="flex h-7 items-center justify-center bg-[#EBEBEB] hover:bg-[#DADADA] text-[#444] cursor-pointer"
            title="Cancel promotion"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
};
