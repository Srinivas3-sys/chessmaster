import { Chess } from 'chess.js';
import type { BotProfile, EngineEvaluation, EngineLine } from '../types/chess';

interface EvaluateOptions {
  depth?: number;
  moveTimeMs?: number;
  multiPV?: number;
}

class StockfishEngineService {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private currentListeners: Set<(line: string) => void> = new Set();
  private queue: Promise<unknown> = Promise.resolve();

  private init(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker('/stockfish/stockfish.js');
        this.worker = worker;

        let settled = false;
        const fail = (err: unknown) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          this.readyPromise = null;
          try {
            worker.terminate();
          } catch {
            // ignore
          }
          if (this.worker === worker) this.worker = null;
          reject(err);
        };

        const timeout = setTimeout(() => {
          fail(new Error('Stockfish worker initialization timed out'));
        }, 8000);

        let uciOk = false;

        const onMessage = (event: MessageEvent<string>) => {
          const raw = typeof event.data === 'string' ? event.data : String(event.data);
          const lines = raw.split(/\r?\n/);
          for (const line of lines) {
            if (!line.trim()) continue;
            if (line === 'uciok') {
              uciOk = true;
              worker.postMessage('isready');
            } else if (line === 'readyok' && uciOk && !settled) {
              settled = true;
              clearTimeout(timeout);
              resolve();
            }
            for (const listener of this.currentListeners) {
              listener(line);
            }
          }
        };

        worker.addEventListener('message', onMessage);
        worker.addEventListener('error', (err) => fail(err));
        worker.addEventListener('messageerror', (err) => fail(err));

        worker.postMessage('uci');
      } catch (err) {
        this.readyPromise = null;
        reject(err);
      }
    });

    return this.readyPromise;
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => {});
    return next;
  }

  private waitForReady(): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          this.currentListeners.delete(listener);
          resolve();
        }
      }, 1500);
      const listener = (line: string) => {
        if (line === 'readyok' && !done) {
          done = true;
          clearTimeout(timer);
          this.currentListeners.delete(listener);
          resolve();
        }
      };
      this.currentListeners.add(listener);
      this.send('stop');
      this.send('isready');
    });
  }

  public stopSearch() {
    this.send('stop');
  }

  public async evaluatePosition(
    fen: string,
    options: EvaluateOptions = {},
  ): Promise<EngineEvaluation> {
    const { depth = 12, moveTimeMs = 700, multiPV = 1 } = options;

    try {
      return await this.runExclusive(async () => {
        await this.init();
        await this.waitForReady();

        return new Promise<EngineEvaluation>((resolve) => {
          const turnIsBlack = fen.split(' ')[1] === 'b';
          const lineMap = new Map<number, EngineLine>();
          let latestDepth = 0;
          let settled = false;

          const finish = (bestMoveFromEngine?: string) => {
            if (settled) return;
            settled = true;
            clearTimeout(safetyTimer);
            this.currentListeners.delete(listener);

            const lines = Array.from(lineMap.values()).sort((a, b) => a.multipv - b.multipv);
            const primary = lines[0];
            const bestMoveUci = bestMoveFromEngine || primary?.bestMoveUci || '';

            if (!bestMoveUci && lines.length === 0) {
              resolve(fallbackEvaluatePosition(fen, multiPV));
              return;
            }

            let cp = primary?.cp ?? 0;
            if (primary?.mate !== undefined) {
              cp = primary.mate > 0 ? 10000 - primary.mate * 10 : -10000 - primary.mate * 10;
            }

            resolve({
              fen,
              depth: latestDepth || primary?.depth || 0,
              lines,
              cp,
              mate: primary?.mate,
              bestMoveUci,
            });
          };

          const listener = (rawLine: string) => {
            if (rawLine.startsWith('info ') && rawLine.includes(' pv ')) {
              const parsed = parseInfoLine(rawLine, turnIsBlack);
              if (parsed) {
                latestDepth = Math.max(latestDepth, parsed.depth);
                lineMap.set(parsed.multipv, parsed);
              }
            } else if (rawLine.startsWith('bestmove ')) {
              const parts = rawLine.trim().split(/\s+/);
              const bm = parts[1] && parts[1] !== '(none)' ? parts[1] : '';
              finish(bm);
            }
          };

          const safetyTimer = setTimeout(() => {
            this.send('stop');
            finish();
          }, Math.max(2500, moveTimeMs + 2500));

          this.currentListeners.add(listener);
          this.send('setoption name UCI_LimitStrength value false');
          this.send('setoption name Skill Level value 20');
          this.send(`setoption name MultiPV value ${multiPV}`);
          this.send(`position fen ${fen}`);
          this.send(`go depth ${depth} movetime ${moveTimeMs}`);
        });
      });
    } catch {
      return fallbackEvaluatePosition(fen, multiPV);
    }
  }

  public async getBotMove(fen: string, bot: BotProfile): Promise<string> {
    try {
      return await this.runExclusive(async () => {
        await this.init();
        await this.waitForReady();

        const useMultiCandidate = bot.blunderRate > 0;
        const multiPV = useMultiCandidate ? 4 : 1;

        return new Promise<string>((resolve) => {
          const turnIsBlack = fen.split(' ')[1] === 'b';
          const lineMap = new Map<number, EngineLine>();
          let settled = false;

          const pickMove = (engineBestMove: string): string => {
            const lines = Array.from(lineMap.values()).sort((a, b) => a.multipv - b.multipv);
            if (useMultiCandidate && lines.length > 1 && Math.random() < bot.blunderRate) {
              const maxIndex = Math.min(lines.length - 1, bot.rating <= 500 ? 3 : 2);
              const idx = Math.floor(Math.random() * maxIndex) + 1;
              if (lines[idx]?.bestMoveUci) {
                return lines[idx].bestMoveUci;
              }
            }
            return engineBestMove || lines[0]?.bestMoveUci || fallbackEvaluatePosition(fen, 1).bestMoveUci;
          };

          const finish = (engineBestMove: string) => {
            if (settled) return;
            settled = true;
            clearTimeout(safetyTimer);
            this.currentListeners.delete(listener);
            resolve(pickMove(engineBestMove));
          };

          const listener = (rawLine: string) => {
            if (rawLine.startsWith('info ') && rawLine.includes(' pv ')) {
              const parsed = parseInfoLine(rawLine, turnIsBlack);
              if (parsed) {
                lineMap.set(parsed.multipv, parsed);
              }
            } else if (rawLine.startsWith('bestmove ')) {
              const parts = rawLine.trim().split(/\s+/);
              const bm = parts[1] && parts[1] !== '(none)' ? parts[1] : '';
              finish(bm);
            }
          };

          const safetyTimer = setTimeout(() => {
            this.send('stop');
            finish('');
          }, Math.max(2000, bot.moveTimeMs + 2000));

          this.currentListeners.add(listener);
          this.send(`setoption name MultiPV value ${multiPV}`);
          this.send(`setoption name Skill Level value ${bot.skillLevel}`);
          if (bot.uciElo && bot.uciElo >= 1320) {
            this.send('setoption name UCI_LimitStrength value true');
            this.send(`setoption name UCI_Elo value ${bot.uciElo}`);
          } else {
            this.send('setoption name UCI_LimitStrength value false');
          }
          this.send(`position fen ${fen}`);
          this.send(`go depth ${bot.depth} movetime ${bot.moveTimeMs}`);
        });
      });
    } catch {
      return fallbackEvaluatePosition(fen, 1).bestMoveUci;
    }
  }
}

function parseInfoLine(line: string, turnIsBlack: boolean): EngineLine | null {
  const depthMatch = line.match(/\bdepth (\d+)/);
  const multipvMatch = line.match(/\bmultipv (\d+)/);
  const cpMatch = line.match(/\bscore cp (-?\d+)/);
  const mateMatch = line.match(/\bscore mate (-?\d+)/);
  const pvMatch = line.match(/\bpv (.+)$/);

  if (!pvMatch) return null;

  const pv = pvMatch[1].trim().split(/\s+/);
  const bestMoveUci = pv[0] || '';
  if (!bestMoveUci) return null;

  const sign = turnIsBlack ? -1 : 1;
  const cp = cpMatch ? parseInt(cpMatch[1], 10) * sign : undefined;
  const mate = mateMatch ? parseInt(mateMatch[1], 10) * sign : undefined;

  return {
    multipv: multipvMatch ? parseInt(multipvMatch[1], 10) : 1,
    depth: depthMatch ? parseInt(depthMatch[1], 10) : 1,
    cp,
    mate,
    pv,
    bestMoveUci,
  };
}

// Fast pure-JS 2-ply tactical fallback evaluator if WASM Worker fails in a sandboxed environment
const PIECE_CP: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

function staticScoreWhiteCp(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -9900 : 9900;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      let val = PIECE_CP[cell.type] || 0;
      // Central & development bonus
      if ((r === 3 || r === 4) && (c === 3 || c === 4)) val += 22;
      else if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 10;
      score += cell.color === 'w' ? val : -val;
    }
  }
  return score;
}

function fallbackEvaluatePosition(fen: string, multiPV = 1): EngineEvaluation {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) {
    return {
      fen,
      depth: 1,
      lines: [],
      cp: staticScoreWhiteCp(chess),
      bestMoveUci: '',
    };
  }

  const isWhiteTurn = chess.turn() === 'w';
  const scored: { uci: string; cp: number; pv: string[] }[] = [];

  for (const mv of moves) {
    chess.move(mv);
    const replies = chess.moves({ verbose: true });
    let bestReplyCp = staticScoreWhiteCp(chess);
    let bestReplyUci = '';

    if (replies.length > 0) {
      bestReplyCp = isWhiteTurn ? Infinity : -Infinity;
      for (const rep of replies.slice(0, 24)) {
        chess.move(rep);
        const s = staticScoreWhiteCp(chess);
        chess.undo();
        if (isWhiteTurn ? s < bestReplyCp : s > bestReplyCp) {
          bestReplyCp = s;
          bestReplyUci = `${rep.from}${rep.to}${rep.promotion || ''}`;
        }
      }
    }

    chess.undo();
    const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    scored.push({
      uci,
      cp: bestReplyCp,
      pv: bestReplyUci ? [uci, bestReplyUci] : [uci],
    });
  }

  scored.sort((a, b) => (isWhiteTurn ? b.cp - a.cp : a.cp - b.cp));

  const lines: EngineLine[] = scored.slice(0, Math.max(1, multiPV)).map((item, idx) => ({
    multipv: idx + 1,
    depth: 2,
    cp: item.cp,
    pv: item.pv,
    bestMoveUci: item.uci,
  }));

  return {
    fen,
    depth: 2,
    lines,
    cp: lines[0]?.cp ?? 0,
    bestMoveUci: lines[0]?.bestMoveUci ?? '',
  };
}

export const stockfishService = new StockfishEngineService();
