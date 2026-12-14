import { Chess } from 'chess.js';
import type { CoachLevel, EngineEvaluation, MoveClassification, PieceColor } from '../types/chess';
import { formatEvalScore } from '../utils/chessHelpers';
import { uciLineToSanSteps, type ValidatedMoveStep } from '../engine/evaluation';
import { analyzePosition, describeMoveFeatures } from './positionAnalyzer';
import type { CandidateMoveCheck } from './moveValidator';

const PIECE_LABEL: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export interface CoachReplyData {
  text: string;
  lines: ValidatedMoveStep[][];
  source: 'gemini' | 'ollama' | 'engine';
}

export function buildTemplateHint(params: {
  fen: string;
  step: 1 | 2 | 3;
  evalData: EngineEvaluation;
  level: CoachLevel;
}): {
  title: string;
  text: string;
  highlightSquare?: string;
  arrow?: { startSquare: string; endSquare: string };
  line?: ValidatedMoveStep[];
} {
  const { fen, step, evalData, level } = params;
  const bestUci = evalData.bestMoveUci;
  const steps = uciLineToSanSteps(fen, evalData.lines[0]?.pv || [bestUci], 4);
  const first = steps[0];

  if (!first) {
    return {
      title: 'Hint',
      text: 'No legal moves remain in this position.',
    };
  }

  const chess = new Chess(fen);
  const piece = chess.get(first.from as never);
  const pieceName = piece ? PIECE_LABEL[piece.type] || 'piece' : 'piece';
  const feature = describeMoveFeatures(fen, first.san);
  const insights = analyzePosition(fen);

  if (step === 1) {
    // Idea only — do not reveal piece or square
    let idea = `Look for a move that ${feature}.`;
    if (insights.inCheck) {
      idea = 'Your king is in check — find the cleanest way to neutralize the threat while staying active.';
    } else if (insights.hangingPieces.some((h) => h.color !== insights.turn)) {
      const target = insights.hangingPieces.find((h) => h.color !== insights.turn)!;
      idea = `Check the opponent's undefended ${target.piece} on ${target.square} — there may be a tactical target!`;
    } else if (level === 'advanced') {
      idea = `Calculate forcing checks, captures, and threats to find the move that ${feature} (Eval: ${formatEvalScore(evalData.cp, evalData.mate)}).`;
    }
    return {
      title: 'Hint 1/3 — The Idea',
      text: idea,
    };
  }

  if (step === 2) {
    // Reveal which piece & starting square
    return {
      title: 'Hint 2/3 — Which Piece',
      text: `Focus on your ${pieceName} on ${first.from}. Find the square where it ${feature}.`,
      highlightSquare: first.from,
    };
  }

  // Step 3: Exact move + arrow + short engine continuation
  return {
    title: 'Hint 3/3 — Best Move',
    text: `Play ${first.san} (${first.from} → ${first.to}), which ${feature}. Best continuation:`,
    arrow: { startSquare: first.from, endSquare: first.to },
    line: steps,
  };
}

export function buildTemplateVerdict(params: {
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  playedFrom: string;
  playedTo: string;
  classification: MoveClassification;
  bestMoveUci: string;
  evalAfter: EngineEvaluation;
  level: CoachLevel;
}): { verdictTitle: string; text: string; lines: ValidatedMoveStep[][] } {
  const {
    fenBefore,
    fenAfter,
    playedSan,
    classification,
    bestMoveUci,
    evalAfter,
    level,
  } = params;

  const bestSteps = uciLineToSanSteps(fenBefore, [bestMoveUci], 1);
  const bestSan = bestSteps[0]?.san;
  const followUpSteps = uciLineToSanSteps(fenAfter, evalAfter.lines[0]?.pv || [], 4);
  const feature = describeMoveFeatures(fenBefore, playedSan);
  const evalStr = formatEvalScore(evalAfter.cp, evalAfter.mate);

  const labelMap: Record<MoveClassification, string> = {
    brilliant: 'Brilliant!!',
    great: 'Great Move!',
    best: 'Best Move',
    excellent: 'Excellent Move',
    good: 'Good Move',
    book: 'Book Move',
    inaccuracy: 'Inaccuracy',
    mistake: 'Mistake',
    miss: 'Missed Opportunity',
    blunder: 'Blunder',
  };

  const verdictTitle = labelMap[classification];
  const lowerVerdict = verdictTitle.toLowerCase();
  const article = /^[aeiou]/i.test(lowerVerdict) ? 'an' : 'a';
  let text = '';

  if (classification === 'best' || classification === 'great' || classification === 'brilliant' || classification === 'excellent' || classification === 'good') {
    text = `${playedSan} is ${article} ${lowerVerdict} — it ${feature}.`;
    if (level !== 'beginner') {
      text += ` Position eval is now ${evalStr}.`;
    }
  } else {
    const bestDesc = bestSan ? describeMoveFeatures(fenBefore, bestSan) : 'keeps better control';
    text = `${playedSan} is ${article} ${lowerVerdict} (eval ${evalStr}).`;
    if (bestSan && bestSan !== playedSan) {
      text += ` ${bestSan} was stronger because it ${bestDesc}.`;
    }
  }

  return {
    verdictTitle,
    text,
    lines: followUpSteps.length > 0 ? [followUpSteps] : [],
  };
}

export function buildTemplateAnswer(params: {
  fen: string;
  question: string;
  evalData: EngineEvaluation;
  level: CoachLevel;
  candidateCheck?: CandidateMoveCheck | null;
  candidateEval?: EngineEvaluation | null;
}): CoachReplyData {
  const { fen, question, evalData, level, candidateCheck, candidateEval } = params;
  const q = question.toLowerCase();
  const insights = analyzePosition(fen);
  const sideToMove: PieceColor = insights.turn;
  const sideWord = sideToMove === 'w' ? 'White' : 'Black';
  const oppWord = sideToMove === 'w' ? 'Black' : 'White';

  const topLineSteps = uciLineToSanSteps(fen, evalData.lines[0]?.pv || [evalData.bestMoveUci], 5);
  const secondLineSteps = evalData.lines[1]
    ? uciLineToSanSteps(fen, evalData.lines[1].pv, 4)
    : [];
  const bestMove = topLineSteps[0];
  const evalStr = formatEvalScore(evalData.cp, evalData.mate);

  // 1. Specific move question ("why not Nf3?")
  if (candidateCheck) {
    if (!candidateCheck.isLegal) {
      return {
        text: `${candidateCheck.rawToken} is not a legal move in this position. Remember to check pins, checks, or blocked paths. Top engine recommendation here:`,
        lines: topLineSteps.length ? [topLineSteps] : [],
        source: 'engine',
      };
    }

    if (candidateEval && candidateCheck.san) {
      const candScore = formatEvalScore(candidateEval.cp, candidateEval.mate);
      const refutationSteps = uciLineToSanSteps(
        candidateCheck.fenAfter!,
        candidateEval.lines[0]?.pv || [candidateEval.bestMoveUci],
        4,
      );
      const replySan = refutationSteps[0]?.san;
      const moveFeature = describeMoveFeatures(fen, candidateCheck.san);

      let diffNote = `Playing ${candidateCheck.san} (${moveFeature}) leads to an evaluation of ${candScore}`;
      if (bestMove && bestMove.san !== candidateCheck.san) {
        diffNote += `, compared to ${bestMove.san} (${evalStr})`;
      }
      diffNote += '.';
      if (replySan) {
        diffNote += ` After ${candidateCheck.san}, ${oppWord} can respond with ${replySan}.`;
      }

      return {
        text: diffNote,
        lines: refutationSteps.length ? [refutationSteps] : topLineSteps.length ? [topLineSteps] : [],
        source: 'engine',
      };
    }
  }

  // 2. "What's the threat?"
  if (q.includes('threat') || q.includes('danger') || q.includes('attack')) {
    const threatLines: ValidatedMoveStep[][] = topLineSteps.length ? [topLineSteps] : [];
    if (insights.inCheck) {
      return {
        text: `${sideWord}'s king is in check! You must address the check immediately with ${bestMove ? bestMove.san : 'a legal defense'}.`,
        lines: threatLines,
        source: 'engine',
      };
    }
    if (insights.hangingPieces.length > 0) {
      const hp = insights.hangingPieces[0];
      const owner = hp.color === 'w' ? 'White' : 'Black';
      return {
        text: `Watch out for ${owner}'s undefended ${hp.piece} on ${hp.square}. ${insights.centerControlNote} Stockfish's best continuation is:`,
        lines: threatLines,
        source: 'engine',
      };
    }
    return {
      text: `There is no immediate undefended piece, though ${oppWord} aims to contest the center (${evalStr}). ${
        bestMove ? `Playing ${bestMove.san} keeps everything protected and active.` : ''
      }`,
      lines: threatLines,
      source: 'engine',
    };
  }

  // 3. "Explain simpler" / "I didn't get it"
  if (q.includes('simpler') || q.includes("didn't get") || q.includes('simple') || q.includes('confused')) {
    const simpleMove = bestMove
      ? `The simplest strong move is ${bestMove.san}, which ${describeMoveFeatures(fen, bestMove.san)}.`
      : 'Focus on king safety and piece activity.';
    const extra =
      insights.moveIdeas[0] || 'Develop your pieces toward the center and keep your king safe.';
    return {
      text: `In plain terms: ${simpleMove} ${extra}.`,
      lines: topLineSteps.length ? [topLineSteps.slice(0, 3)] : [],
      source: 'engine',
    };
  }

  // 4. "What's the plan?" or general question
  const lines: ValidatedMoveStep[][] = [];
  if (topLineSteps.length) lines.push(topLineSteps);
  if (secondLineSteps.length && level !== 'beginner') lines.push(secondLineSteps);

  const planParts = [
    bestMove
      ? `For ${sideWord}, Stockfish favors ${bestMove.san} (${evalStr}), which ${describeMoveFeatures(fen, bestMove.san)}.`
      : `Current evaluation is ${evalStr}.`,
    insights.centerControlNote,
    level === 'beginner' ? insights.kingSafetyNote : insights.tacticalMotifs[0] || insights.kingSafetyNote,
  ];

  return {
    text: planParts.filter(Boolean).join(' '),
    lines,
    source: 'engine',
  };
}
