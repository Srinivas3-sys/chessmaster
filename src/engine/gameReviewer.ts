import { Chess } from 'chess.js';
import type {
  MoveClassification,
  PieceColor,
  PlayedMove,
  SavedGame,
} from '../types/chess';
import { stockfishService } from './stockfishWorker';
import { classifyMoveFromWinLoss, cpToWinPercent } from './evaluation';
import { detectOpeningFromSans } from '../data/openingNames';
import { uciToSan } from '../utils/chessHelpers';
import { describeMoveFeatures } from '../coach/positionAnalyzer';

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function materialBalanceForColor(fen: string, color: PieceColor): number {
  const chess = new Chess(fen);
  let total = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      const val = PIECE_VALUES[cell.type] || 0;
      total += cell.color === color ? val : -val;
    }
  }
  return total;
}

export function computeLichessAccuracy(winLosses: number[]): number {
  if (winLosses.length === 0) return 100;
  const scores = winLosses.map((wl) => {
    const raw = 103.1668 * Math.exp(-0.04354 * wl) - 3.1669;
    return Math.max(0, Math.min(100, raw));
  });
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return Math.round(avg * 10) / 10;
}

export function parsePgnToSavedGame(
  pgn: string,
  meta?: Partial<Pick<SavedGame, 'id' | 'whiteName' | 'whiteRating' | 'blackName' | 'blackRating' | 'playerColor' | 'timeControlLabel'>>,
): SavedGame | null {
  try {
    const loader = new Chess();
    loader.loadPgn(pgn);
    const history = loader.history({ verbose: true });
    if (history.length === 0) return null;

    const replay = new Chess();
    const moves: PlayedMove[] = [];
    for (let i = 0; i < history.length; i++) {
      const h = history[i];
      const fenBefore = replay.fen();
      const mv = replay.move({
        from: h.from,
        to: h.to,
        promotion: h.promotion,
      });
      if (!mv) break;
      moves.push({
        ply: i + 1,
        moveNumber: Math.floor(i / 2) + 1,
        color: mv.color,
        san: mv.san,
        uci: `${mv.from}${mv.to}${mv.promotion || ''}`,
        from: mv.from,
        to: mv.to,
        fenBefore,
        fenAfter: replay.fen(),
        captured: mv.captured,
        promotion: mv.promotion,
        isCheck: replay.inCheck(),
        isCheckmate: replay.isCheckmate(),
      });
    }

    const headers = loader.getHeaders();
    const opening = detectOpeningFromSans(moves.map((m) => m.san));

    let winner: PieceColor | 'draw' = 'draw';
    let sublabel = 'Game Complete';
    if (replay.isCheckmate()) {
      winner = replay.turn() === 'w' ? 'b' : 'w';
      sublabel = 'by Checkmate';
    } else if (headers.Result === '1-0') {
      winner = 'w';
      sublabel = 'White Won';
    } else if (headers.Result === '0-1') {
      winner = 'b';
      sublabel = 'Black Won';
    }

    const whiteName = meta?.whiteName || headers.White || 'White';
    const blackName = meta?.blackName || headers.Black || 'Black';

    return {
      id: meta?.id || `pgn-${Date.now()}`,
      createdAt: Date.now(),
      playerColor: meta?.playerColor || 'w',
      whiteName,
      whiteRating: meta?.whiteRating || Number(headers.WhiteElo) || 1500,
      blackName,
      blackRating: meta?.blackRating || Number(headers.BlackElo) || 1500,
      timeControlLabel: meta?.timeControlLabel || headers.TimeControl || 'Rapid',
      openingName: opening.name,
      pgn,
      result: {
        winner,
        reason: replay.isCheckmate() ? 'checkmate' : 'resignation',
        label: winner === 'w' ? `${whiteName} Won` : winner === 'b' ? `${blackName} Won` : 'Game Drawn',
        sublabel,
      },
      moves,
    };
  } catch {
    return null;
  }
}

export async function analyzeGameWithStockfish(
  game: SavedGame,
  onProgress: (completedPlies: number, totalPlies: number) => void,
  shouldAbort: () => boolean,
): Promise<SavedGame> {
  const total = game.moves.length;
  if (total === 0) return game;

  // Evaluate starting position (ply 0)
  const startFen = game.moves[0].fenBefore;
  let prevEval = await stockfishService.evaluatePosition(startFen, {
    depth: 8,
    moveTimeMs: 85,
    multiPV: 2,
  });

  const reviewedMoves: PlayedMove[] = [];
  const whiteWinLosses: number[] = [];
  const blackWinLosses: number[] = [];

  for (let i = 0; i < total; i++) {
    if (shouldAbort()) {
      return game;
    }

    const mv = game.moves[i];
    const currEval = await stockfishService.evaluatePosition(mv.fenAfter, {
      depth: 8,
      moveTimeMs: 85,
      multiPV: 2,
    });

    const winBeforeWhite = cpToWinPercent(prevEval.cp, prevEval.mate);
    const winAfterWhite = cpToWinPercent(currEval.cp, currEval.mate);
    const isBestMove = prevEval.bestMoveUci === mv.uci;

    // Detect book moves within first 10 plies when recognized by opening dictionary
    const prefixSans = game.moves.slice(0, i + 1).map((m) => m.san);
    const openingMatch = detectOpeningFromSans(prefixSans);
    const isBookMove =
      i < 10 &&
      openingMatch.name !== 'Irregular Opening' &&
      openingMatch.name !== "King's Pawn Opening" &&
      openingMatch.name !== "Queen's Pawn Opening" &&
      Math.abs(currEval.cp) < 110;

    // Detect sacrifice (mover loses material on this ply while staying >= ~equal)
    const matBefore = materialBalanceForColor(mv.fenBefore, mv.color);
    const matAfter = materialBalanceForColor(mv.fenAfter, mv.color);
    const isSacrifice = isBestMove && matAfter < matBefore && !mv.promotion;

    // Detect "only good move" (Great)
    let wasOnlyGoodMove = false;
    if (isBestMove && prevEval.lines[1]) {
      const win2White = cpToWinPercent(prevEval.lines[1].cp ?? 0, prevEval.lines[1].mate);
      const moverWin1 = mv.color === 'w' ? winBeforeWhite : 100 - winBeforeWhite;
      const moverWin2 = mv.color === 'w' ? win2White : 100 - win2White;
      if (moverWin1 - moverWin2 >= 14) {
        wasOnlyGoodMove = true;
      }
    }

    const moverBestWin = mv.color === 'w' ? winBeforeWhite : 100 - winBeforeWhite;
    const bestMoveWasWinning = moverBestWin >= 72;

    const { classification, winLoss } = classifyMoveFromWinLoss({
      winPctBeforeWhite: winBeforeWhite,
      winPctAfterWhite: winAfterWhite,
      moverColor: mv.color,
      isBestMove,
      isBookMove,
      isSacrifice,
      wasOnlyGoodMove,
      bestMoveWasWinning,
    });

    if (mv.color === 'w') whiteWinLosses.push(winLoss);
    else blackWinLosses.push(winLoss);

    const bestMoveSan = prevEval.bestMoveUci
      ? uciToSan(mv.fenBefore, prevEval.bestMoveUci)
      : mv.san;

    reviewedMoves.push({
      ...mv,
      classification,
      evalCp: currEval.cp,
      evalMate: currEval.mate,
      bestMoveUci: prevEval.bestMoveUci,
      bestMoveSan,
      winPercentBefore: winBeforeWhite,
      winPercentAfter: winAfterWhite,
    });

    prevEval = currEval;
    onProgress(i + 1, total);
  }

  return {
    ...game,
    moves: reviewedMoves,
    whiteAccuracy: computeLichessAccuracy(whiteWinLosses),
    blackAccuracy: computeLichessAccuracy(blackWinLosses),
  };
}

export function buildReviewCoachCommentary(move: PlayedMove | null, openingName: string): {
  headline: string;
  body: string;
} {
  if (!move) {
    return {
      headline: 'Game Review Ready',
      body: `Starting position (${openingName}). Step through moves or click "Next Key Moment" to inspect turning points.`,
    };
  }

  const cls: MoveClassification = move.classification || 'good';
  const feature = describeMoveFeatures(move.fenBefore, move.san);

  const labels: Record<MoveClassification, string> = {
    brilliant: 'Brilliant!!',
    great: 'Great Move!',
    best: 'Best Move',
    excellent: 'Excellent',
    good: 'Good',
    book: 'Book Move',
    inaccuracy: 'Inaccuracy',
    mistake: 'Mistake',
    miss: 'Missed Win',
    blunder: 'Blunder',
  };

  const title = `${move.moveNumber}${move.color === 'w' ? '.' : '...'} ${move.san} — ${labels[cls]}`;

  if (cls === 'book') {
    return {
      headline: title,
      body: `${move.san} is standard opening theory in the ${openingName}.`,
    };
  }

  if (cls === 'brilliant') {
    return {
      headline: title,
      body: `A brilliant sacrifice! ${move.san} ${feature} while keeping a decisive initiative.`,
    };
  }

  if (cls === 'great') {
    return {
      headline: title,
      body: `Great find! ${move.san} was the only move that preserves the advantage and ${feature}.`,
    };
  }

  if (cls === 'best' || cls === 'excellent' || cls === 'good') {
    return {
      headline: title,
      body: `${move.san} ${feature}, maintaining solid control of the position.`,
    };
  }

  const bestHint =
    move.bestMoveSan && move.bestMoveSan !== move.san
      ? ` ${move.bestMoveSan} was stronger (${describeMoveFeatures(move.fenBefore, move.bestMoveSan)}).`
      : '';

  if (cls === 'inaccuracy') {
    return {
      headline: title,
      body: `${move.san} slightly loosens your grip.${bestHint} Click "Retry" to find the cleaner move!`,
    };
  }

  if (cls === 'miss') {
    return {
      headline: title,
      body: `You missed a big chance! ${move.san} ${feature}, whereas ${move.bestMoveSan || 'another move'} created winning pressure.`,
    };
  }

  return {
    headline: title,
    body: `${move.san} gives away significant evaluation.${bestHint} Try "Show Best Move" or "Retry" to spot the refutation.`,
  };
}
