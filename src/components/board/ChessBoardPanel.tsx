import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import type { Arrow, PieceDropHandlerArgs, SquareHandlerArgs } from 'react-chessboard';
import type { BoardThemeId, MoveClassification, PieceColor } from '../../types/chess';
import { BOARD_THEMES } from '../../data/boardThemes';
import { findCheckedKingSquare } from '../../utils/chessHelpers';
import { PromotionModal } from './PromotionModal';

export interface QueuedPremove {
  from: string;
  to: string;
  promotion?: 'q' | 'n' | 'r' | 'b';
}

interface ChessBoardPanelProps {
  fen: string;
  orientation: PieceColor;
  boardTheme: BoardThemeId;
  showCoordinates: boolean;
  highlightLegalMoves: boolean;
  animationSpeedMs: number;
  interactive: boolean;
  /** Which color the human controls; undefined means both colors (e.g. analysis) */
  playerColor?: PieceColor;
  allowPremoves?: boolean;
  lastMove?: { from: string; to: string } | null;
  customArrows?: Arrow[];
  /** Optional custom square highlight colors (e.g. Hint 2 piece square) */
  customSquareHighlights?: Record<string, string>;
  premove?: QueuedPremove | null;
  onSetPremove?: (premove: QueuedPremove | null) => void;
  onMove: (from: string, to: string, promotion?: 'q' | 'n' | 'r' | 'b') => boolean;
  /** Optional classification badge rendered on destination square (for Game Review) */
  classificationBadge?: { square: string; classification: MoveClassification } | null;
  boardId?: string;
}

const BADGE_META: Record<
  MoveClassification,
  { symbol: string; bg: string; fg: string; label: string }
> = {
  brilliant: { symbol: '!!', bg: '#1BADA6', fg: '#FFFFFF', label: 'Brilliant' },
  great: { symbol: '!', bg: '#5B8BBF', fg: '#FFFFFF', label: 'Great' },
  best: { symbol: '★', bg: '#81B64C', fg: '#FFFFFF', label: 'Best' },
  excellent: { symbol: '✓', bg: '#96BC4B', fg: '#FFFFFF', label: 'Excellent' },
  good: { symbol: '✓', bg: '#7FA650', fg: '#FFFFFF', label: 'Good' },
  book: { symbol: '📖', bg: '#A88865', fg: '#FFFFFF', label: 'Book' },
  inaccuracy: { symbol: '?!', bg: '#F7C631', fg: '#1E1C19', label: 'Inaccuracy' },
  mistake: { symbol: '?', bg: '#E6912C', fg: '#FFFFFF', label: 'Mistake' },
  miss: { symbol: '✕', bg: '#E06C50', fg: '#FFFFFF', label: 'Miss' },
  blunder: { symbol: '??', bg: '#CA3431', fg: '#FFFFFF', label: 'Blunder' },
};

export const ChessBoardPanel: React.FC<ChessBoardPanelProps> = ({
  fen,
  orientation,
  boardTheme,
  showCoordinates,
  highlightLegalMoves,
  animationSpeedMs,
  interactive,
  playerColor,
  allowPremoves = true,
  lastMove,
  customArrows = [],
  customSquareHighlights = {},
  premove,
  onSetPremove,
  onMove,
  classificationBadge,
  boardId = 'main-board',
}) => {
  const theme = BOARD_THEMES[boardTheme];
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [rightClickedSquares, setRightClickedSquares] = useState<Record<string, boolean>>({});
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
    isPremove: boolean;
  } | null>(null);

  // Clear selection & right-click square highlights on FEN change
  useEffect(() => {
    setSelectedSquare(null);
    setRightClickedSquares({});
    setPendingPromotion(null);
  }, [fen]);

  const game = useMemo(() => new Chess(fen), [fen]);
  const turnColor: PieceColor = game.turn();
  const isPlayersTurn = !playerColor || turnColor === playerColor;
  const checkedKingSq = useMemo(() => findCheckedKingSquare(fen), [fen]);

  // Compute legal target squares from selectedSquare
  const legalTargets = useMemo(() => {
    const map: Record<string, { isCapture: boolean }> = {};
    if (!selectedSquare || !interactive || !highlightLegalMoves) return map;

    if (isPlayersTurn) {
      const moves = game.moves({ square: selectedSquare as never, verbose: true });
      for (const m of moves) {
        map[m.to] = { isCapture: Boolean(m.captured) || m.flags.includes('e') };
      }
    }
    return map;
  }, [game, selectedSquare, interactive, highlightLegalMoves, isPlayersTurn]);

  const checkIsPromotion = useCallback(
    (from: string, to: string): PieceColor | null => {
      const piece = game.get(from as never);
      if (!piece || piece.type !== 'p') return null;
      if (piece.color === 'w' && to[1] === '8') return 'w';
      if (piece.color === 'b' && to[1] === '1') return 'b';
      return null;
    },
    [game],
  );

  const attemptMoveOrPremove = useCallback(
    (from: string, to: string): boolean => {
      if (!interactive || from === to) return false;

      if (!isPlayersTurn) {
        if (allowPremoves && playerColor && onSetPremove) {
          const piece = game.get(from as never);
          if (piece && piece.color === playerColor) {
            const promoColor = checkIsPromotion(from, to);
            if (promoColor) {
              setPendingPromotion({ from, to, color: promoColor, isPremove: true });
              return false;
            }
            onSetPremove({ from, to });
            setSelectedSquare(null);
            return false; // Keep piece visually in place until bot replies
          }
        }
        return false;
      }

      // Check legal move first
      const legalMoves = game.moves({ square: from as never, verbose: true });
      const matching = legalMoves.filter((m) => m.to === to);
      if (matching.length === 0) return false;

      if (matching.some((m) => m.promotion)) {
        setPendingPromotion({ from, to, color: turnColor, isPremove: false });
        return false;
      }

      const ok = onMove(from, to);
      if (ok) {
        setSelectedSquare(null);
        setRightClickedSquares({});
      }
      return ok;
    },
    [
      interactive,
      isPlayersTurn,
      allowPremoves,
      playerColor,
      onSetPremove,
      game,
      checkIsPromotion,
      turnColor,
      onMove,
    ],
  );

  const handlePieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
      if (!targetSquare) return false;
      return attemptMoveOrPremove(sourceSquare, targetSquare);
    },
    [attemptMoveOrPremove],
  );

  const handleSquareClick = useCallback(
    ({ square }: SquareHandlerArgs) => {
      setRightClickedSquares({});
      if (!interactive) return;

      if (selectedSquare) {
        if (selectedSquare === square) {
          setSelectedSquare(null);
          return;
        }
        if (attemptMoveOrPremove(selectedSquare, square)) {
          return;
        }
        // If clicked another own piece, switch selection
        const clickedPiece = game.get(square as never);
        if (
          clickedPiece &&
          ((isPlayersTurn && clickedPiece.color === turnColor) ||
            (!isPlayersTurn && allowPremoves && clickedPiece.color === playerColor))
        ) {
          setSelectedSquare(square);
          return;
        }
        setSelectedSquare(null);
        return;
      }

      const piece = game.get(square as never);
      if (
        piece &&
        ((isPlayersTurn && piece.color === turnColor) ||
          (!isPlayersTurn && allowPremoves && piece.color === playerColor))
      ) {
        setSelectedSquare(square);
      }
    },
    [
      interactive,
      selectedSquare,
      attemptMoveOrPremove,
      game,
      isPlayersTurn,
      turnColor,
      allowPremoves,
      playerColor,
    ],
  );

  const handleSquareRightClick = useCallback(
    ({ square }: SquareHandlerArgs) => {
      // Right-clicking cancels premove first if one is queued
      if (premove && onSetPremove) {
        onSetPremove(null);
      }
      setRightClickedSquares((prev) => ({
        ...prev,
        [square]: !prev[square],
      }));
    },
    [premove, onSetPremove],
  );

  const mergedSquareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};

    if (lastMove) {
      styles[lastMove.from] = { backgroundColor: theme.lastMoveHighlight };
      styles[lastMove.to] = { backgroundColor: theme.lastMoveHighlight };
    }

    if (selectedSquare) {
      styles[selectedSquare] = { backgroundColor: theme.selectedSquareHighlight };
    }

    if (premove) {
      styles[premove.from] = { backgroundColor: 'rgba(220, 74, 74, 0.45)' };
      styles[premove.to] = { backgroundColor: 'rgba(220, 74, 74, 0.55)' };
    }

    if (checkedKingSq) {
      styles[checkedKingSq] = {
        background:
          'radial-gradient(circle, rgba(235,45,45,0.92) 0%, rgba(200,20,20,0.6) 45%, rgba(200,20,20,0) 75%)',
      };
    }

    for (const [sq, color] of Object.entries(customSquareHighlights)) {
      styles[sq] = {
        ...styles[sq],
        backgroundColor: color,
      };
    }

    for (const [sq, active] of Object.entries(rightClickedSquares)) {
      if (active) {
        styles[sq] = {
          ...styles[sq],
          backgroundColor: 'rgba(235, 97, 80, 0.65)',
        };
      }
    }

    return styles;
  }, [lastMove, selectedSquare, premove, checkedKingSq, customSquareHighlights, rightClickedSquares, theme]);

  const squareRenderer = useCallback(
    ({
      square,
      children,
    }: SquareHandlerArgs & { children?: React.ReactNode }) => {
      const targetInfo = legalTargets[square];
      const showBadge = classificationBadge && classificationBadge.square === square;
      const badgeMeta = showBadge ? BADGE_META[classificationBadge.classification] : null;

      return (
        <div
          className="relative w-full h-full"
          style={mergedSquareStyles[square]}
        >
          {children}

          {/* Legal move dot / capture ring */}
          {targetInfo && !targetInfo.isCapture && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
              <div className="h-[28%] w-[28%] rounded-full bg-black/22" />
            </div>
          )}
          {targetInfo && targetInfo.isCapture && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
              <div className="h-[84%] w-[84%] rounded-full border-[5px] border-black/22" />
            </div>
          )}

          {/* Game Review Classification Icon Badge */}
          {badgeMeta && (
            <div
              className="pointer-events-none absolute -top-1.5 -right-1.5 z-20 flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full text-[10px] sm:text-[11px] font-extrabold shadow-md ring-2 ring-[#262421]"
              style={{ backgroundColor: badgeMeta.bg, color: badgeMeta.fg }}
              title={badgeMeta.label}
            >
              {badgeMeta.symbol}
            </div>
          )}
        </div>
      );
    },
    [legalTargets, classificationBadge, mergedSquareStyles],
  );

  return (
    <div className="relative w-full aspect-square rounded-md overflow-hidden shadow-2xl ring-1 ring-black/50 select-none">
      <Chessboard
        options={{
          id: boardId,
          position: fen,
          boardOrientation: orientation === 'w' ? 'white' : 'black',
          showNotation: showCoordinates,
          animationDurationInMs: animationSpeedMs,
          showAnimations: animationSpeedMs > 0,
          allowDragging: interactive,
          allowDrawingArrows: true,
          clearArrowsOnClick: true,
          clearArrowsOnPositionChange: true,
          arrows: customArrows,
          canDragPiece: ({ piece }) => {
            if (!interactive) return false;
            const pieceColor = piece.pieceType[0] as PieceColor;
            if (!playerColor) return pieceColor === turnColor;
            if (isPlayersTurn) return pieceColor === playerColor && pieceColor === turnColor;
            return allowPremoves && pieceColor === playerColor;
          },
          onPieceDrop: handlePieceDrop,
          onSquareClick: handleSquareClick,
          onSquareRightClick: handleSquareRightClick,
          squareStyles: mergedSquareStyles,
          squareRenderer,
          lightSquareStyle: { backgroundColor: theme.lightSquare },
          darkSquareStyle: { backgroundColor: theme.darkSquare },
          lightSquareNotationStyle: {
            color: theme.lightCoordColor,
            fontWeight: 700,
            fontSize: '10px',
            lineHeight: 1,
          },
          darkSquareNotationStyle: {
            color: theme.darkCoordColor,
            fontWeight: 700,
            fontSize: '10px',
            lineHeight: 1,
          },
          alphaNotationStyle: {
            bottom: '2px',
            right: '3px',
            fontSize: '10px',
            lineHeight: 1,
          },
          numericNotationStyle: {
            top: '2px',
            left: '3px',
            fontSize: '10px',
            lineHeight: 1,
          },
          arrowOptions: {
            colors: {
              default: 'rgba(255, 170, 0, 0.85)',
              shift: 'rgba(129, 182, 76, 0.9)',
              ctrl: 'rgba(235, 97, 80, 0.9)',
              alt: 'rgba(78, 138, 199, 0.9)',
              meta: 'rgba(27, 173, 166, 0.9)',
            },
            color: 'rgba(255, 170, 0, 0.85)',
            secondaryColor: 'rgba(129, 182, 76, 0.9)',
            tertiaryColor: 'rgba(235, 97, 80, 0.9)',
            arrowLengthReducerDenominator: 8,
            sameTargetArrowLengthReducerDenominator: 3,
            arrowWidthDenominator: 5,
            activeArrowWidthMultiplier: 1.0,
            opacity: 0.88,
            activeOpacity: 0.95,
            arrowStartOffset: 0.08,
          },
        }}
      />

      {/* Pawn Promotion Picker */}
      {pendingPromotion && (
        <PromotionModal
          color={pendingPromotion.color}
          targetSquare={pendingPromotion.to}
          orientation={orientation}
          onCancel={() => setPendingPromotion(null)}
          onSelect={(promoPiece) => {
            const { from, to, isPremove } = pendingPromotion;
            setPendingPromotion(null);
            if (isPremove && onSetPremove) {
              onSetPremove({ from, to, promotion: promoPiece });
              setSelectedSquare(null);
            } else {
              onMove(from, to, promoPiece);
              setSelectedSquare(null);
            }
          }}
        />
      )}
    </div>
  );
};
