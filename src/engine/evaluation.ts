import { Chess } from 'chess.js';
import type { MoveClassification, PieceColor } from '../types/chess';

export interface ValidatedMoveStep {
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
}

/** Lichess centipawn -> Win% formula (0..100 from White's perspective) */
export function cpToWinPercent(cp: number, mate?: number): number {
  if (mate !== undefined) {
    return mate > 0 ? 100 : 0;
  }
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Classify a move using Lichess-style win-percentage loss from the mover's perspective.
 */
export function classifyMoveFromWinLoss(params: {
  winPctBeforeWhite: number;
  winPctAfterWhite: number;
  moverColor: PieceColor;
  isBestMove: boolean;
  isBookMove?: boolean;
  isSacrifice?: boolean;
  wasOnlyGoodMove?: boolean;
  bestMoveWasWinning?: boolean;
}): { classification: MoveClassification; winLoss: number } {
  const {
    winPctBeforeWhite,
    winPctAfterWhite,
    moverColor,
    isBestMove,
    isBookMove = false,
    isSacrifice = false,
    wasOnlyGoodMove = false,
    bestMoveWasWinning = false,
  } = params;

  if (isBookMove) {
    return { classification: 'book', winLoss: 0 };
  }

  const moverBefore = moverColor === 'w' ? winPctBeforeWhite : 100 - winPctBeforeWhite;
  const moverAfter = moverColor === 'w' ? winPctAfterWhite : 100 - winPctAfterWhite;
  const winLoss = Math.max(0, moverBefore - moverAfter);

  if (isBestMove) {
    if (isSacrifice && moverAfter >= 48) {
      return { classification: 'brilliant', winLoss };
    }
    if (wasOnlyGoodMove && moverAfter >= 52) {
      return { classification: 'great', winLoss };
    }
    return { classification: 'best', winLoss };
  }

  if (winLoss <= 2) {
    return { classification: 'excellent', winLoss };
  }
  if (winLoss <= 5) {
    return { classification: 'good', winLoss };
  }
  if (winLoss <= 10) {
    return { classification: 'inaccuracy', winLoss };
  }
  if (winLoss <= 20) {
    if (bestMoveWasWinning && moverAfter < 58) {
      return { classification: 'miss', winLoss };
    }
    return { classification: 'mistake', winLoss };
  }
  return { classification: 'blunder', winLoss };
}

/** Convert an array of UCI moves from a starting FEN into validated SAN steps */
export function uciLineToSanSteps(
  startFen: string,
  uciMoves: string[],
  maxMoves = 6,
): ValidatedMoveStep[] {
  const steps: ValidatedMoveStep[] = [];
  try {
    const chess = new Chess(startFen);
    for (const uci of uciMoves.slice(0, maxMoves)) {
      if (!uci || uci.length < 4) break;
      const fenBefore = chess.fen();
      const move = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? (uci[4] as 'q' | 'n' | 'r' | 'b') : undefined,
      });
      if (!move) break;
      steps.push({
        san: move.san,
        uci,
        from: move.from,
        to: move.to,
        fenBefore,
        fenAfter: chess.fen(),
      });
    }
  } catch {
    return steps;
  }
  return steps;
}
