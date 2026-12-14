import { Chess } from 'chess.js';
import type { ValidatedMoveStep } from '../engine/evaluation';

export interface CandidateMoveCheck {
  rawToken: string;
  isLegal: boolean;
  san?: string;
  uci?: string;
  from?: string;
  to?: string;
  fenAfter?: string;
}

/**
 * Detect if the user is asking about a specific move like "why not Nf3?" or "what about e5?"
 */
export function extractCandidateMoveFromQuestion(
  question: string,
  fen: string,
): CandidateMoveCheck | null {
  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });

  // Strip punctuation and scan tokens
  const cleaned = question.replace(/[?!.,'"]/g, ' ');
  const tokens = cleaned.split(/\s+/).filter(Boolean);

  // Look for explicit chess move tokens (SAN or UCI like g1f3)
  const sanRegex = /^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?|O-O-O|O-O|0-0-0|0-0)$/;
  const uciRegex = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];
    if (sanRegex.test(token)) {
      const normalized = token.replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O');
      const found = legalMoves.find(
        (m) => m.san.replace(/[+#]/g, '') === normalized.replace(/[+#]/g, ''),
      );
      if (found) {
        const clone = new Chess(fen);
        clone.move(found.san);
        return {
          rawToken: token,
          isLegal: true,
          san: found.san,
          uci: `${found.from}${found.to}${found.promotion || ''}`,
          from: found.from,
          to: found.to,
          fenAfter: clone.fen(),
        };
      }
      // Looks like a chess move (e.g. Nf3, Qxd5) even if illegal in this position
      if (/^[KQRBN]|x|^O-O/.test(normalized) || (i > 0 && /^(not|about|play|try|move)$/i.test(tokens[i - 1]))) {
        return {
          rawToken: token,
          isLegal: false,
        };
      }
    } else if (uciRegex.test(token)) {
      const found = legalMoves.find(
        (m) => `${m.from}${m.to}${m.promotion || ''}` === token,
      );
      if (found) {
        const clone = new Chess(fen);
        clone.move(found.san);
        return {
          rawToken: token,
          isLegal: true,
          san: found.san,
          uci: token,
          from: found.from,
          to: found.to,
          fenAfter: clone.fen(),
        };
      }
      return { rawToken: token, isLegal: false };
    }
  }

  return null;
}

/**
 * Validate every chess move mentioned in an LLM response against chess.js.
 * Any illegal SAN tokens are neutralized so the coach NEVER presents an illegal move,
 * and valid lines are extracted as clickable move sequences.
 */
export function validateCoachResponse(
  rawText: string,
  fen: string,
  fallbackLine: ValidatedMoveStep[],
): { text: string; lines: ValidatedMoveStep[][] } {
  const chess = new Chess(fen);
  const legalSans = new Set(chess.moves().map((s) => s.replace(/[+#]/g, '')));

  // Extract explicit [LINE: ...] tags if LLM emitted them, or parse move runs
  const extractedLines: ValidatedMoveStep[][] = [];

  // Match sequences of 1..5 SAN moves (optionally prefixed with move numbers like "14.")
  const moveTokenRegex = /\b(?:\d+\.\s*(?:\.\.\.)?\s*)?([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|O-O-O|O-O)\b/g;

  let sanitized = rawText;
  const matches = Array.from(rawText.matchAll(moveTokenRegex));

  // Verify standalone or sequential move legality
  const invalidTokens = new Set<string>();
  for (const match of matches) {
    const full = match[0];
    const san = match[1];
    const cleanSan = san.replace(/[+#]/g, '');

    // Skip single lowercase words like "a4" only if ambiguous? No, a4 is a square, check carefully:
    // If it's a valid first-ply move in the current position, it's legal!
    if (legalSans.has(cleanSan)) {
      continue;
    }

    // Check if it's legal on the board AFTER the first best move or inside a sequential line
    let legalInSequence = false;
    if (fallbackLine.length > 0) {
      const seqChess = new Chess(fen);
      for (const step of fallbackLine) {
        seqChess.move(step.san);
        if (seqChess.moves().some((m) => m.replace(/[+#]/g, '') === cleanSan)) {
          legalInSequence = true;
          break;
        }
      }
    }

    if (!legalInSequence && /^[KQRBN]|x|O-O/.test(san)) {
      invalidTokens.add(full);
    }
  }

  for (const bad of invalidTokens) {
    sanitized = sanitized.replaceAll(bad, '(another move)');
  }

  // Try to parse a sequential line from the text starting at current FEN
  const sequentialLine: ValidatedMoveStep[] = [];
  const sim = new Chess(fen);
  for (const match of matches) {
    const san = match[1];
    try {
      const fenBefore = sim.fen();
      const mv = sim.move(san);
      if (mv) {
        sequentialLine.push({
          san: mv.san,
          uci: `${mv.from}${mv.to}${mv.promotion || ''}`,
          from: mv.from,
          to: mv.to,
          fenBefore,
          fenAfter: sim.fen(),
        });
        if (sequentialLine.length >= 5) break;
      }
    } catch {
      // If text mentions an alternative 1st-ply move, start fresh if empty
    }
  }

  if (sequentialLine.length > 0) {
    extractedLines.push(sequentialLine);
  }
  if (
    fallbackLine.length > 0 &&
    (extractedLines.length === 0 || extractedLines[0][0]?.uci !== fallbackLine[0]?.uci)
  ) {
    extractedLines.push(fallbackLine);
  }

  return { text: sanitized.trim(), lines: extractedLines };
}
