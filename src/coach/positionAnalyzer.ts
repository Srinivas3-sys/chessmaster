import { Chess } from 'chess.js';
import type { PieceColor } from '../types/chess';

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export interface PositionInsights {
  turn: PieceColor;
  inCheck: boolean;
  materialDelta: number; // + for white, - for black
  centerControlNote: string;
  kingSafetyNote: string;
  hangingPieces: { square: string; color: PieceColor; piece: string }[];
  tacticalMotifs: string[];
  moveIdeas: string[];
}

export function analyzePosition(fen: string): PositionInsights {
  const chess = new Chess(fen);
  const turn = chess.turn();
  const inCheck = chess.inCheck();

  let whiteMat = 0;
  let blackMat = 0;
  const board = chess.board();
  const hangingPieces: { square: string; color: PieceColor; piece: string }[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      if (cell.color === 'w') whiteMat += PIECE_VALUES[cell.type];
      else blackMat += PIECE_VALUES[cell.type];

      if (cell.type !== 'k') {
        const oppColor: PieceColor = cell.color === 'w' ? 'b' : 'w';
        const attackedByOpp = chess.isAttacked(cell.square, oppColor);
        const defendedBySelf = chess.isAttacked(cell.square, cell.color);
        if (attackedByOpp && !defendedBySelf) {
          hangingPieces.push({
            square: cell.square,
            color: cell.color,
            piece: PIECE_NAMES[cell.type],
          });
        }
      }
    }
  }

  // Check castling rights / king safety
  const fenParts = fen.split(' ');
  const castling = fenParts[2] || '-';
  const canWhiteCastle = castling.includes('K') || castling.includes('Q');
  const canBlackCastle = castling.includes('k') || castling.includes('q');
  const kingSafetyNote =
    turn === 'w'
      ? canWhiteCastle
        ? 'White still has castling rights to tuck the king to safety.'
        : 'White king safety depends on keeping pawns intact around the king.'
      : canBlackCastle
        ? 'Black still has castling rights to secure the king.'
        : 'Black king safety depends on solid pawn cover and piece defense.';

  // Center squares inspection
  const centerSquares = ['d4', 'e4', 'd5', 'e5'] as const;
  let whiteCenter = 0;
  let blackCenter = 0;
  for (const sq of centerSquares) {
    const p = chess.get(sq);
    if (p?.color === 'w') whiteCenter++;
    else if (p?.color === 'b') blackCenter++;
  }
  const centerControlNote =
    whiteCenter > blackCenter
      ? 'White has a strong pawn/piece presence in the center.'
      : blackCenter > whiteCenter
        ? 'Black controls key central squares.'
        : 'The center is balanced and contested by both sides.';

  const tacticalMotifs: string[] = [];
  if (inCheck) tacticalMotifs.push('The king is currently in check — respond immediately.');
  for (const hp of hangingPieces.slice(0, 2)) {
    const owner = hp.color === 'w' ? 'White' : 'Black';
    tacticalMotifs.push(`${owner}'s ${hp.piece} on ${hp.square} is undefended.`);
  }

  const moveIdeas: string[] = [];
  if (canWhiteCastle && turn === 'w') moveIdeas.push('Look to castle and connect rooks');
  if (canBlackCastle && turn === 'b') moveIdeas.push('Look to castle and connect rooks');
  moveIdeas.push('Improve your least active piece toward the center');

  return {
    turn,
    inCheck,
    materialDelta: whiteMat - blackMat,
    centerControlNote,
    kingSafetyNote,
    hangingPieces,
    tacticalMotifs,
    moveIdeas,
  };
}

export function describeMoveFeatures(fenBefore: string, san: string): string {
  const chess = new Chess(fenBefore);
  const move = chess.move(san);
  if (!move) return 'improves your position';

  const parts: string[] = [];
  if (chess.isCheckmate()) return 'delivers checkmate';
  if (chess.inCheck()) parts.push('gives check');
  if (move.flags.includes('k') || move.flags.includes('q')) parts.push('castles your king to safety and activates a rook');
  if (move.captured) parts.push(`captures a ${PIECE_NAMES[move.captured] || 'piece'} on ${move.to}`);
  if (move.promotion) parts.push(`promotes a pawn to a ${PIECE_NAMES[move.promotion]}`);
  if (['d4', 'e4', 'd5', 'e5', 'c4', 'c5', 'f4', 'f5'].includes(move.to) && !move.captured) {
    parts.push(`claims central influence on ${move.to}`);
  }
  if ((move.piece === 'n' || move.piece === 'b') && (move.from[1] === '1' || move.from[1] === '8')) {
    parts.push(`develops your ${PIECE_NAMES[move.piece]} to an active square`);
  }

  if (parts.length === 0) {
    parts.push(`repositions the ${PIECE_NAMES[move.piece]} from ${move.from} to ${move.to}`);
  }
  return parts.join(' and ');
}
