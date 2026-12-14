import { Chess } from 'chess.js';
import type { PieceColor } from '../types/chess';

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const STARTING_COUNTS: Record<string, number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
};

export interface MaterialSummary {
  /** Pieces captured BY White (i.e. black pieces missing from board) */
  capturedByWhite: string[];
  /** Pieces captured BY Black (i.e. white pieces missing from board) */
  capturedByBlack: string[];
  /** Positive = White ahead, Negative = Black ahead */
  advantage: number;
}

export function computeMaterialFromFen(fen: string): MaterialSummary {
  const chess = new Chess(fen);
  const board = chess.board();

  const whiteOnBoard: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const blackOnBoard: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  let whiteTotal = 0;
  let blackTotal = 0;

  for (const row of board) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      if (cell.color === 'w') {
        whiteOnBoard[cell.type] = (whiteOnBoard[cell.type] || 0) + 1;
        whiteTotal += PIECE_VALUES[cell.type] || 0;
      } else {
        blackOnBoard[cell.type] = (blackOnBoard[cell.type] || 0) + 1;
        blackTotal += PIECE_VALUES[cell.type] || 0;
      }
    }
  }

  const order = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: string[] = [];
  const capturedByBlack: string[] = [];

  for (const piece of order) {
    const missingBlack = Math.max(0, STARTING_COUNTS[piece] - (blackOnBoard[piece] || 0));
    for (let i = 0; i < missingBlack; i++) {
      capturedByWhite.push(`b${piece.toUpperCase()}`);
    }
    const missingWhite = Math.max(0, STARTING_COUNTS[piece] - (whiteOnBoard[piece] || 0));
    for (let i = 0; i < missingWhite; i++) {
      capturedByBlack.push(`w${piece.toUpperCase()}`);
    }
  }

  return {
    capturedByWhite,
    capturedByBlack,
    advantage: whiteTotal - blackTotal,
  };
}

export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  if (clamped < 20 && clamped > 0) {
    const mins = Math.floor(clamped / 60);
    const secs = (clamped % 60).toFixed(1).padStart(4, '0');
    return `${mins}:${secs}`;
  }
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function findCheckedKingSquare(fen: string): string | null {
  const chess = new Chess(fen);
  if (!chess.inCheck()) return null;
  const turn: PieceColor = chess.turn();
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.type === 'k' && cell.color === turn) {
        return cell.square;
      }
    }
  }
  return null;
}

export function formatEvalScore(cp: number, mate?: number): string {
  if (mate !== undefined) {
    return `${mate > 0 ? '+' : '-'}M${Math.abs(mate)}`;
  }
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

export function uciToSan(fen: string, uci: string): string {
  if (!uci || uci.length < 4) return uci;
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    return move ? move.san : uci;
  } catch {
    return uci;
  }
}
