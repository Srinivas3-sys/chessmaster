import { Chess } from 'chess.js';
import type {
  CoachLevel,
  CoachProvider,
  EngineEvaluation,
  MoveClassification,
  PieceColor,
} from '../types/chess';
import { stockfishService } from '../engine/stockfishWorker';
import {
  classifyMoveFromWinLoss,
  cpToWinPercent,
  uciLineToSanSteps,
  type ValidatedMoveStep,
} from '../engine/evaluation';
import { formatEvalScore } from '../utils/chessHelpers';
import { extractCandidateMoveFromQuestion, validateCoachResponse } from './moveValidator';
import { analyzePosition } from './positionAnalyzer';
import {
  buildTemplateAnswer,
  buildTemplateHint,
  buildTemplateVerdict,
  type CoachReplyData,
} from './templateFallback';

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;

export async function getProgressiveCoachHint(params: {
  fen: string;
  step: 1 | 2 | 3;
  level: CoachLevel;
}): Promise<{
  title: string;
  text: string;
  highlightSquare?: string;
  arrow?: { startSquare: string; endSquare: string };
  line?: ValidatedMoveStep[];
}> {
  const evalData = await stockfishService.evaluatePosition(params.fen, {
    depth: 13,
    moveTimeMs: 520,
    multiPV: 1,
  });

  return buildTemplateHint({
    fen: params.fen,
    step: params.step,
    evalData,
    level: params.level,
  });
}

export async function evaluatePlayedMoveVerdict(params: {
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  playedUci: string;
  playedFrom: string;
  playedTo: string;
  moverColor: PieceColor;
  level: CoachLevel;
}): Promise<{
  classification: MoveClassification;
  verdictTitle: string;
  text: string;
  lines: ValidatedMoveStep[][];
}> {
  const { fenBefore, fenAfter, playedSan, playedUci, playedFrom, playedTo, moverColor, level } = params;

  const evalBefore = await stockfishService.evaluatePosition(fenBefore, {
    depth: 11,
    moveTimeMs: 360,
    multiPV: 2,
  });
  const evalAfter = await stockfishService.evaluatePosition(fenAfter, {
    depth: 11,
    moveTimeMs: 360,
    multiPV: 1,
  });

  const winBefore = cpToWinPercent(evalBefore.cp, evalBefore.mate);
  const winAfter = cpToWinPercent(evalAfter.cp, evalAfter.mate);
  const isBestMove = evalBefore.bestMoveUci === playedUci;

  // Check if second best move was significantly worse (for "Great")
  const line2 = evalBefore.lines[1];
  let wasOnlyGoodMove = false;
  if (isBestMove && line2) {
    const win2 = cpToWinPercent(line2.cp ?? 0, line2.mate);
    const moverWinBest = moverColor === 'w' ? winBefore : 100 - winBefore;
    const moverWin2 = moverColor === 'w' ? win2 : 100 - win2;
    if (moverWinBest - moverWin2 >= 14) {
      wasOnlyGoodMove = true;
    }
  }

  const { classification } = classifyMoveFromWinLoss({
    winPctBeforeWhite: winBefore,
    winPctAfterWhite: winAfter,
    moverColor,
    isBestMove,
    wasOnlyGoodMove,
  });

  const verdict = buildTemplateVerdict({
    fenBefore,
    fenAfter,
    playedSan,
    playedFrom,
    playedTo,
    classification,
    bestMoveUci: evalBefore.bestMoveUci,
    evalAfter,
    level,
  });

  return {
    classification,
    ...verdict,
  };
}

export async function askCoachQuestion(params: {
  fen: string;
  moveHistorySans: string[];
  question: string;
  level: CoachLevel;
  provider: CoachProvider;
  ollamaUrl: string;
  ollamaModel: string;
}): Promise<CoachReplyData> {
  const { fen, moveHistorySans, question, level, provider, ollamaUrl, ollamaModel } = params;

  // 1. Always ground with Stockfish MultiPV=3 first
  const evalData = await stockfishService.evaluatePosition(fen, {
    depth: 12,
    moveTimeMs: 550,
    multiPV: 3,
  });

  // 2. If user asked about a specific move ("why not Nf3?"), verify & evaluate it too
  const candidateCheck = extractCandidateMoveFromQuestion(question, fen);
  let candidateEval: EngineEvaluation | null = null;
  if (candidateCheck?.isLegal && candidateCheck.fenAfter) {
    candidateEval = await stockfishService.evaluatePosition(candidateCheck.fenAfter, {
      depth: 11,
      moveTimeMs: 420,
      multiPV: 1,
    });
  }

  const topLineSteps = uciLineToSanSteps(fen, evalData.lines[0]?.pv || [evalData.bestMoveUci], 5);

  // If template provider or illegal move shortcut or missing Gemini key
  if (
    provider === 'template' ||
    (candidateCheck && !candidateCheck.isLegal) ||
    (provider === 'gemini' && (!GEMINI_API_KEY || GEMINI_API_KEY.trim() === ''))
  ) {
    return buildTemplateAnswer({
      fen,
      question,
      evalData,
      level,
      candidateCheck,
      candidateEval,
    });
  }

  // 3. Build strictly Stockfish-grounded prompt
  const prompt = buildGroundedPrompt({
    fen,
    moveHistorySans,
    question,
    level,
    evalData,
    candidateCheck,
    candidateEval,
  });

  try {
    let rawAnswer = '';
    if (provider === 'gemini' && GEMINI_API_KEY) {
      rawAnswer = await callGeminiFreeTier(prompt, GEMINI_API_KEY);
    } else if (provider === 'ollama') {
      rawAnswer = await callLocalOllama(prompt, ollamaUrl, ollamaModel);
    }

    if (rawAnswer.trim()) {
      const validated = validateCoachResponse(rawAnswer, fen, topLineSteps);
      return {
        text: validated.text,
        lines: validated.lines,
        source: provider === 'ollama' ? 'ollama' : 'gemini',
      };
    }
  } catch {
    // Seamless fallback to Stockfish-backed template coach if offline / quota / CORS
  }

  return buildTemplateAnswer({
    fen,
    question,
    evalData,
    level,
    candidateCheck,
    candidateEval,
  });
}

function buildGroundedPrompt(params: {
  fen: string;
  moveHistorySans: string[];
  question: string;
  level: CoachLevel;
  evalData: EngineEvaluation;
  candidateCheck: ReturnType<typeof extractCandidateMoveFromQuestion>;
  candidateEval: EngineEvaluation | null;
}): string {
  const { fen, moveHistorySans, question, level, evalData, candidateCheck, candidateEval } = params;
  const chess = new Chess(fen);
  const turn = chess.turn() === 'w' ? 'White' : 'Black';
  const insights = analyzePosition(fen);

  const engineLinesText = evalData.lines
    .map((line, idx) => {
      const steps = uciLineToSanSteps(fen, line.pv, 5).map((s) => s.san).join(' ');
      const score = formatEvalScore(line.cp ?? 0, line.mate);
      return `Line ${idx + 1} (${score}): ${steps}`;
    })
    .join('\n');

  let candidateSection = '';
  if (candidateCheck?.isLegal && candidateEval && candidateCheck.fenAfter) {
    const candScore = formatEvalScore(candidateEval.cp, candidateEval.mate);
    const refSteps = uciLineToSanSteps(
      candidateCheck.fenAfter,
      candidateEval.lines[0]?.pv || [candidateEval.bestMoveUci],
      4,
    )
      .map((s) => s.san)
      .join(' ');
    candidateSection = `\nUser asked about move ${candidateCheck.san}: Stockfish evaluates it at ${candScore} with best reply line: ${refSteps}`;
  }

  const levelInstruction =
    level === 'beginner'
      ? 'Explain like a friendly coach to a beginner (avoid deep notation, focus on safety, pieces, and simple plans in 2-3 short sentences).'
      : level === 'intermediate'
        ? 'Explain clearly to an intermediate club player (mention tactics, plans, pawn structure, and key moves in 2-4 sentences).'
        : 'Give concise master-level insight referencing concrete calculation, positional imbalances, and engine lines.';

  return `You are ChessMentor, an accurate chess coach. ONLY mention moves that are legal in the current FEN or explicitly present in the Stockfish lines below. Never invent moves.

Current FEN: ${fen}
Side to move: ${turn}
Recent moves: ${moveHistorySans.slice(-12).join(' ') || 'Starting position'}
Positional notes: ${insights.centerControlNote} ${insights.kingSafetyNote} ${insights.tacticalMotifs.join(' ')}
Stockfish top lines (White perspective):
${engineLinesText}${candidateSection}

Level: ${level}. ${levelInstruction}
User question: "${question}"
Answer concisely in plain English:`;
}

async function callGeminiFreeTier(prompt: string, apiKey: string): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 260,
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

async function callLocalOllama(prompt: string, baseUrl: string, model: string): Promise<string> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${cleanUrl}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model || 'llama3.2',
      prompt,
      stream: false,
      options: { temperature: 0.3 },
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama HTTP ${res.status}`);
  }
  const data = await res.json();
  return data?.response || '';
}
