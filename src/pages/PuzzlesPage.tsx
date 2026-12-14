import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Chess } from 'chess.js';
import type { Arrow } from 'react-chessboard';
import {
  Flame,
  Lightbulb,
  Eye,
  ArrowRight,
  Timer,
  Trophy,
  Tag,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Puzzle as PuzzleIcon,
  RotateCcw,
} from 'lucide-react';
import puzzlesData from '../data/puzzles.json';
import type { PieceColor, UserSettings } from '../types/chess';
import {
  loadPuzzleStats,
  saveLastActivity,
  savePuzzleStats,
  type PuzzleStats,
} from '../services/storage';
import { askCoachQuestion } from '../coach/coachService';
import type { ValidatedMoveStep } from '../engine/evaluation';
import { soundEngine } from '../utils/sound';
import { formatClock } from '../utils/chessHelpers';
import { ChessBoardPanel } from '../components/board/ChessBoardPanel';
import { CoachChatPanel, type CoachChatMessage } from '../components/coach/CoachChatPanel';

interface PuzzleItem {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
  title: string;
}

type PuzzleMode = 'rated' | 'rush' | 'theme';
type RightTab = 'puzzle' | 'coach';

const ALL_PUZZLES = puzzlesData as PuzzleItem[];

const THEME_LABELS: Record<string, string> = {
  all: 'All Themes',
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  backRankMate: 'Back Rank',
  fork: 'Fork',
  pin: 'Pin',
  skewer: 'Skewer',
  sacrifice: 'Sacrifice',
  deflection: 'Deflection',
  discoveredAttack: 'Discovered Attack',
  attackingF2F7: 'Attacking f2/f7',
  endgame: 'Endgame',
  capture: 'Free Material',
  opening: 'Opening',
  advantage: 'Winning Advantage',
  kingSafety: 'King Safety',
};

interface PuzzlesPageProps {
  settings: UserSettings;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
}

export const PuzzlesPage: React.FC<PuzzlesPageProps> = ({ settings, onUpdateSettings }) => {
  const [stats, setStats] = useState<PuzzleStats>(() => loadPuzzleStats());
  const [mode, setMode] = useState<PuzzleMode>('rated');
  const [selectedTheme, setSelectedTheme] = useState<string>('all');
  const [rightTab, setRightTab] = useState<RightTab>('puzzle');

  // Active puzzle state
  const [puzzleIndex, setPuzzleIndex] = useState<number>(2); // Start on Daily Puzzle cm-003 or first matching
  const [moveIndex, setMoveIndex] = useState<number>(0);
  const [currentFen, setCurrentFen] = useState<string>(ALL_PUZZLES[2].fen);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<'solving' | 'solved' | 'failed'>('solving');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    square: string;
  } | null>(null);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [hintSquare, setHintSquare] = useState<Record<string, string>>({});
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [showSolutionRunning, setShowSolutionRunning] = useState<boolean>(false);

  // Puzzle Rush state
  const [rushActive, setRushActive] = useState<boolean>(false);
  const [rushScore, setRushScore] = useState<number>(0);
  const [rushStrikes, setRushStrikes] = useState<number>(0);
  const [rushSecondsLeft, setRushSecondsLeft] = useState<number>(180);
  const [rushOver, setRushOver] = useState<boolean>(false);

  // Coach state
  const [coachMessages, setCoachMessages] = useState<CoachChatMessage[]>([
    {
      id: 'puzzle-coach-welcome',
      role: 'coach',
      title: 'Tactical Coach',
      text: 'Look for checks, captures, and threats! Ask me "What is the threat?" or "What is the plan?" if you want a nudge.',
      source: 'engine',
    },
  ]);
  const [coachLoading, setCoachLoading] = useState<boolean>(false);
  const [previewStep, setPreviewStep] = useState<ValidatedMoveStep | null>(null);

  const puzzleList = useMemo(() => {
    if (mode === 'theme' && selectedTheme !== 'all') {
      const filtered = ALL_PUZZLES.filter((p) => p.themes.includes(selectedTheme));
      return filtered.length > 0 ? filtered : ALL_PUZZLES;
    }
    if (mode === 'rush') {
      return [...ALL_PUZZLES].sort((a, b) => a.rating - b.rating);
    }
    return ALL_PUZZLES;
  }, [mode, selectedTheme]);

  const activePuzzle = puzzleList[puzzleIndex % puzzleList.length] || ALL_PUZZLES[0];
  const solverColor: PieceColor = useMemo(() => {
    const c = new Chess(activePuzzle.fen);
    return c.turn();
  }, [activePuzzle.fen]);

  const solutionTimerRef = useRef<number | null>(null);

  const loadPuzzle = useCallback(
    (idx: number, list: PuzzleItem[]) => {
      if (solutionTimerRef.current) {
        window.clearTimeout(solutionTimerRef.current);
        solutionTimerRef.current = null;
      }
      const target = list[idx % list.length] || ALL_PUZZLES[0];
      setPuzzleIndex(idx % list.length);
      setMoveIndex(0);
      setCurrentFen(target.fen);
      setLastMove(null);
      setStatus('solving');
      setFeedbackBanner(null);
      setRatingDelta(null);
      setHintLevel(0);
      setHintSquare({});
      setArrows([]);
      setShowSolutionRunning(false);
      setPreviewStep(null);
    },
    [],
  );

  // Switch mode / theme cleanly
  const handleSelectMode = (nextMode: PuzzleMode) => {
    setMode(nextMode);
    if (nextMode === 'rush') {
      const sorted = [...ALL_PUZZLES].sort((a, b) => a.rating - b.rating);
      setRushActive(true);
      setRushScore(0);
      setRushStrikes(0);
      setRushSecondsLeft(180);
      setRushOver(false);
      loadPuzzle(0, sorted);
    } else {
      setRushActive(false);
      setRushOver(false);
      if (nextMode === 'rated') {
        // Pick an unattempted puzzle close to user's puzzle rating
        const sortedByClosenss = [...ALL_PUZZLES]
          .map((p, i) => ({
            i,
            diff: Math.abs(p.rating - stats.rating) + (stats.solvedIds.includes(p.id) ? 300 : 0),
          }))
          .sort((a, b) => a.diff - b.diff);
        loadPuzzle(sortedByClosenss[0]?.i || 0, ALL_PUZZLES);
      } else {
        loadPuzzle(0, ALL_PUZZLES);
      }
    }
  };

  // Puzzle Rush countdown clock
  useEffect(() => {
    if (mode !== 'rush' || !rushActive || rushOver) return;
    const id = window.setInterval(() => {
      setRushSecondsLeft((prev) => {
        if (prev <= 1) {
          setRushActive(false);
          setRushOver(true);
          soundEngine.playGameEnd();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, rushActive, rushOver]);

  const recordOutcome = useCallback(
    (solved: boolean, puzzle: PuzzleItem) => {
      const k = 24;
      const expected = 1 / (1 + Math.pow(10, (puzzle.rating - stats.rating) / 400));
      const delta = mode === 'rated' ? Math.round(k * ((solved ? 1 : 0) - expected)) : 0;

      const nextRating = Math.max(400, stats.rating + delta);
      const nextStreak = solved ? stats.streak + 1 : 0;
      const nextBestStreak = Math.max(stats.bestStreak, nextStreak);
      const nextSolvedIds =
        solved && !stats.solvedIds.includes(puzzle.id)
          ? [...stats.solvedIds, puzzle.id]
          : stats.solvedIds;

      const nextThemeStats = { ...stats.themeStats };
      for (const theme of puzzle.themes) {
        const cur = nextThemeStats[theme] || { solved: 0, failed: 0 };
        nextThemeStats[theme] = {
          solved: cur.solved + (solved ? 1 : 0),
          failed: cur.failed + (solved ? 0 : 1),
        };
      }

      const nextRushScore = mode === 'rush' && solved ? rushScore + 1 : rushScore;
      const nextRushBest = Math.max(stats.rushBestScore, nextRushScore);

      const updated: PuzzleStats = {
        rating: nextRating,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        solvedCount: stats.solvedCount + (solved ? 1 : 0),
        attemptedCount: stats.attemptedCount + 1,
        rushBestScore: nextRushBest,
        solvedIds: nextSolvedIds,
        themeStats: nextThemeStats,
      };
      setStats(updated);
      savePuzzleStats(updated);
      if (mode === 'rated') setRatingDelta(delta);

      saveLastActivity({
        section: 'puzzles',
        title: `Puzzles • Rating ${nextRating}`,
        subtitle: `Streak ${nextStreak} • ${solved ? 'Solved' : 'Practicing'} ${puzzle.title}`,
        timestamp: Date.now(),
      });
    },
    [stats, mode, rushScore],
  );

  const handleNextPuzzle = useCallback(() => {
    if (mode === 'rated') {
      // Pick closest puzzle near new rating not matching current id
      const candidates = puzzleList
        .map((p, idx) => ({
          idx,
          score:
            (p.id === activePuzzle.id ? 9999 : 0) +
            Math.abs(p.rating - stats.rating) +
            (stats.solvedIds.includes(p.id) ? 250 : 0),
        }))
        .sort((a, b) => a.score - b.score);
      loadPuzzle(candidates[0]?.idx ?? (puzzleIndex + 1) % puzzleList.length, puzzleList);
    } else {
      loadPuzzle((puzzleIndex + 1) % puzzleList.length, puzzleList);
    }
  }, [mode, puzzleList, activePuzzle.id, stats.rating, stats.solvedIds, puzzleIndex, loadPuzzle]);

  const handlePuzzleMove = (
    from: string,
    to: string,
    promotion?: 'q' | 'n' | 'r' | 'b',
  ): boolean => {
    if (status !== 'solving' || showSolutionRunning || rushOver) return false;

    const chess = new Chess(currentFen);
    let mv;
    try {
      mv = chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!mv) return false;

    const playedUci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    const expectedUci = activePuzzle.moves[moveIndex];
    const isAltMate =
      chess.isCheckmate() &&
      (activePuzzle.themes.includes('mateIn1') || moveIndex === activePuzzle.moves.length - 1);

    if (playedUci !== expectedUci && !isAltMate) {
      soundEngine.playError();
      setFeedbackBanner({
        type: 'error',
        text: `${mv.san} is not the best move — try again!`,
        square: to,
      });

      if (mode === 'rush') {
        const nextStrikes = rushStrikes + 1;
        setRushStrikes(nextStrikes);
        recordOutcome(false, activePuzzle);
        if (nextStrikes >= 3) {
          setRushActive(false);
          setRushOver(true);
          soundEngine.playGameEnd();
        } else {
          setTimeout(() => handleNextPuzzle(), 650);
        }
      } else if (status === 'solving') {
        // Record miss once per puzzle
        if (ratingDelta === null) {
          recordOutcome(false, activePuzzle);
        }
      }
      return false;
    }

    // Correct move!
    setCurrentFen(chess.fen());
    setLastMove({ from, to });
    setHintSquare({});
    setArrows([]);
    setHintLevel(0);

    const nextIdx = moveIndex + 1;
    if (nextIdx >= activePuzzle.moves.length || chess.isCheckmate()) {
      soundEngine.playSuccess();
      setStatus('solved');
      setFeedbackBanner({
        type: 'success',
        text: 'Puzzle Solved!',
        square: to,
      });
      recordOutcome(true, activePuzzle);
      if (mode === 'rush') {
        setRushScore((s) => s + 1);
        setTimeout(() => handleNextPuzzle(), 650);
      }
      return true;
    }

    // Opponent replies automatically after short pause
    soundEngine.playMove();
    setMoveIndex(nextIdx);
    const oppUci = activePuzzle.moves[nextIdx];
    window.setTimeout(() => {
      const oppChess = new Chess(chess.fen());
      const oppMove = oppChess.move({
        from: oppUci.slice(0, 2),
        to: oppUci.slice(2, 4),
        promotion: oppUci[4] as 'q' | 'n' | 'r' | 'b' | undefined,
      });
      if (oppMove) {
        if (oppChess.isCheck()) soundEngine.playCheck();
        else if (oppMove.captured) soundEngine.playCapture();
        else soundEngine.playMove();
        setCurrentFen(oppChess.fen());
        setLastMove({ from: oppMove.from, to: oppMove.to });
        setMoveIndex(nextIdx + 1);
      }
    }, 320);

    return true;
  };

  const handleHint = () => {
    if (status !== 'solving') return;
    const expectedUci = activePuzzle.moves[moveIndex];
    if (!expectedUci) return;
    const from = expectedUci.slice(0, 2);
    const to = expectedUci.slice(2, 4);

    if (hintLevel === 0) {
      setHintLevel(1);
      setHintSquare({ [from]: 'rgba(247, 198, 49, 0.55)' });
    } else {
      setHintLevel(2);
      setHintSquare({ [from]: 'rgba(247, 198, 49, 0.55)' });
      setArrows([{ startSquare: from, endSquare: to, color: 'rgba(129, 182, 76, 0.94)' }]);
    }
  };

  const handleShowSolution = () => {
    if (showSolutionRunning || status === 'solved') return;
    setShowSolutionRunning(true);
    if (ratingDelta === null) {
      recordOutcome(false, activePuzzle);
    }

    let stepIdx = moveIndex;
    let fenCursor = currentFen;

    const playNext = () => {
      if (stepIdx >= activePuzzle.moves.length) {
        setShowSolutionRunning(false);
        setStatus('failed');
        return;
      }
      const uci = activePuzzle.moves[stepIdx];
      const c = new Chess(fenCursor);
      const mv = c.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4] as 'q' | 'n' | 'r' | 'b' | undefined,
      });
      if (!mv) {
        setShowSolutionRunning(false);
        return;
      }
      fenCursor = c.fen();
      setCurrentFen(fenCursor);
      setLastMove({ from: mv.from, to: mv.to });
      setArrows([{ startSquare: mv.from, endSquare: mv.to, color: 'rgba(129, 182, 76, 0.9)' }]);
      soundEngine.playMove();
      stepIdx++;
      setMoveIndex(stepIdx);
      solutionTimerRef.current = window.setTimeout(playNext, 550);
    };

    playNext();
  };

  const handleAskPuzzleCoach = async (question: string) => {
    setCoachMessages((prev) => [
      ...prev,
      { id: `pu-${Date.now()}`, role: 'user', text: question },
    ]);
    setCoachLoading(true);
    try {
      const reply = await askCoachQuestion({
        fen: currentFen,
        moveHistorySans: [],
        question,
        level: settings.coachLevel,
        provider: settings.coachProvider,
        ollamaUrl: settings.ollamaUrl,
        ollamaModel: settings.ollamaModel,
      });
      setCoachMessages((prev) => [
        ...prev,
        {
          id: `pc-${Date.now()}`,
          role: 'coach',
          title: 'Coach Maya',
          text: reply.text,
          lines: reply.lines,
          source: reply.source,
        },
      ]);
    } finally {
      setCoachLoading(false);
    }
  };

  const displayedBoardFen = previewStep ? previewStep.fenAfter : currentFen;

  return (
    <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-4 px-2 sm:px-5 py-3 pb-24 md:pb-4 min-h-full lg:h-screen lg:overflow-hidden">
      {/* Left: Square Board */}
      <div className="flex flex-col justify-center w-full max-w-[min(94vw,640px)] lg:w-[min(56vw,calc(100vh-110px))] lg:max-w-[740px]">
        {/* Top Turn Banner */}
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-[#262421] px-3.5 py-2 border border-[#3A3733]/70">
          <div className="flex items-center gap-2">
            <span className="text-xl leading-none">{solverColor === 'w' ? '♔' : '♚'}</span>
            <span className="text-sm font-extrabold text-white">
              {solverColor === 'w' ? 'White to move' : 'Black to move'}
            </span>
          </div>
          <span className="text-xs font-bold text-[#BABABA] truncate">{activePuzzle.title}</span>
        </div>

        <div className="relative">
          <ChessBoardPanel
            boardId="puzzles-board"
            fen={displayedBoardFen}
            orientation={solverColor}
            boardTheme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            highlightLegalMoves={settings.highlightLegalMoves}
            animationSpeedMs={settings.animationSpeedMs}
            interactive={status === 'solving' && !previewStep && !rushOver}
            playerColor={solverColor}
            allowPremoves={false}
            lastMove={lastMove}
            customArrows={
              previewStep
                ? [{ startSquare: previewStep.from, endSquare: previewStep.to, color: 'rgba(129, 182, 76, 0.92)' }]
                : arrows
            }
            customSquareHighlights={hintSquare}
            onMove={handlePuzzleMove}
          />

          {/* Animated Green Check / Red X Feedback Overlay */}
          {feedbackBanner && (
            <div
              className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold shadow-2xl cm-animate-in ${
                feedbackBanner.type === 'success'
                  ? 'bg-[#81B64C] text-white'
                  : 'bg-[#CA3431] text-white'
              }`}
            >
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 animate-bounce" />
              ) : (
                <XCircle className="h-5 w-5 shrink-0" />
              )}
              <span>{feedbackBanner.text}</span>
            </div>
          )}

          {/* Puzzle Rush Summary Overlay */}
          {mode === 'rush' && rushOver && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
              <div className="w-full max-w-xs rounded-2xl bg-[#262421] border border-[#3A3733] p-6 text-center space-y-4 shadow-2xl cm-animate-in">
                <Trophy className="mx-auto h-10 w-10 text-[#F5C451]" />
                <div>
                  <h2 className="text-xl font-extrabold text-white">Puzzle Rush Complete!</h2>
                  <p className="mt-1 text-sm text-[#BABABA]">
                    Score: <strong className="text-[#A3D160] text-lg">{rushScore}</strong> • Best:{' '}
                    <strong className="text-white">{stats.rushBestScore}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectMode('rush')}
                  className="cm-btn-green w-full py-2.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Play Rush Again</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Panel */}
      <div className="flex flex-col w-full max-w-[min(94vw,640px)] lg:w-[390px] xl:w-[420px] lg:h-[calc(100vh-24px)] rounded-xl bg-[#262421] border border-[#3A3733]/80 shadow-2xl overflow-hidden shrink-0">
        {/* Top Tabs: Puzzles | Coach */}
        <div className="grid grid-cols-2 border-b border-[#3A3733]/80 bg-[#1F1D1A]">
          <button
            type="button"
            onClick={() => setRightTab('puzzle')}
            className={`relative flex items-center justify-center gap-1.5 py-3 text-sm font-bold cursor-pointer ${
              rightTab === 'puzzle' ? 'text-white bg-[#262421]' : 'text-[#BABABA] hover:text-white'
            }`}
          >
            <PuzzleIcon className={`h-4 w-4 ${rightTab === 'puzzle' ? 'text-[#81B64C]' : ''}`} />
            <span>Puzzles</span>
            {rightTab === 'puzzle' && <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#81B64C]" />}
          </button>

          <button
            type="button"
            onClick={() => setRightTab('coach')}
            className={`relative flex items-center justify-center gap-1.5 py-3 text-sm font-bold cursor-pointer ${
              rightTab === 'coach' ? 'text-white bg-[#262421]' : 'text-[#BABABA] hover:text-white'
            }`}
          >
            <MessageSquare className={`h-4 w-4 ${rightTab === 'coach' ? 'text-[#81B64C]' : ''}`} />
            <span>Coach</span>
            {rightTab === 'coach' && <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#81B64C]" />}
          </button>
        </div>

        {rightTab === 'puzzle' ? (
          <div className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* Mode Switcher */}
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#1F1D1A] p-1 border border-[#3A3733]/70">
                {[
                  { id: 'rated' as PuzzleMode, label: 'Rated' },
                  { id: 'rush' as PuzzleMode, label: 'Puzzle Rush' },
                  { id: 'theme' as PuzzleMode, label: 'By Theme' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectMode(m.id)}
                    className={`rounded-md py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      mode === m.id
                        ? 'bg-[#81B64C] text-white shadow'
                        : 'text-[#BABABA] hover:text-white hover:bg-[#2C2A26]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Theme Filter */}
              {mode === 'theme' && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#BABABA]">
                    Tactical Theme
                  </label>
                  <select
                    value={selectedTheme}
                    onChange={(e) => {
                      const th = e.target.value;
                      setSelectedTheme(th);
                      const filtered =
                        th === 'all'
                          ? ALL_PUZZLES
                          : ALL_PUZZLES.filter((p) => p.themes.includes(th));
                      loadPuzzle(0, filtered.length ? filtered : ALL_PUZZLES);
                    }}
                    className="mt-1 w-full rounded-lg bg-[#1F1D1A] border border-[#3A3733] px-3 py-2 text-xs font-bold text-white focus:border-[#81B64C] focus:outline-none"
                  >
                    {Object.entries(THEME_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Rush HUD */}
              {mode === 'rush' && (
                <div className="flex items-center justify-between rounded-xl bg-[#1F1D1A] border border-[#3A3733] px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <Timer className="h-4 w-4 text-[#F5C451]" />
                    <span className="text-lg font-extrabold text-white tabular-nums">
                      {formatClock(rushSecondsLeft)}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-[#A3D160] tabular-nums">
                    Score: {rushScore}
                  </div>
                  <div className="flex items-center gap-1" aria-label="Strikes">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className={`flex h-5 w-5 items-center justify-center rounded text-xs font-extrabold ${
                          i < rushStrikes
                            ? 'bg-[#CA3431] text-white'
                            : 'bg-[#312E2B] text-[#6A6762]'
                        }`}
                      >
                        ✕
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Rating + Streak Cards */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#BABABA]">
                    Your Rating
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-white tabular-nums">
                      {stats.rating}
                    </span>
                    {ratingDelta !== null && (
                      <span
                        className={`text-xs font-extrabold tabular-nums ${
                          ratingDelta >= 0 ? 'text-[#A3D160]' : 'text-[#E57373]'
                        }`}
                      >
                        {ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta}
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#BABABA]">
                    Current Streak
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <Flame className="h-5 w-5 text-[#E6912C]" />
                    <span className="text-2xl font-extrabold text-white tabular-nums">
                      {stats.streak}
                    </span>
                    <span className="text-[11px] text-[#8E8B86] ml-auto">
                      Best {stats.bestStreak}
                    </span>
                  </div>
                </div>
              </div>

              {/* Current Puzzle Metadata */}
              <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#BABABA]">Puzzle Rating</span>
                  <span className="rounded bg-[#3C3A37] px-2 py-0.5 text-xs font-extrabold text-white tabular-nums">
                    {activePuzzle.rating}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activePuzzle.themes.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 rounded-md bg-[#2C2A26] px-2 py-0.5 text-[11px] font-semibold text-[#D6D4D0] border border-[#3A3733]/60"
                    >
                      <Tag className="h-3 w-3 text-[#81B64C]" />
                      {THEME_LABELS[t] || t}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer Controls */}
            <div className="border-t border-[#3A3733]/80 bg-[#211F1C] p-3 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleHint}
                  disabled={status !== 'solving' || rushOver}
                  className="cm-btn-dark flex items-center justify-center gap-1.5 py-2.5 text-xs text-[#F5C451] cursor-pointer"
                >
                  <Lightbulb className="h-4 w-4" />
                  <span>{hintLevel === 0 ? 'Hint' : 'Show Move Arrow'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShowSolution}
                  disabled={status === 'solved' || showSolutionRunning || mode === 'rush'}
                  className="cm-btn-dark flex items-center justify-center gap-1.5 py-2.5 text-xs cursor-pointer"
                >
                  <Eye className="h-4 w-4" />
                  <span>Solution</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleNextPuzzle}
                disabled={rushOver}
                className="cm-btn-green w-full py-2.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Next Puzzle</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-hidden flex flex-col">
            <CoachChatPanel
              messages={coachMessages}
              loading={coachLoading}
              hintStep={0}
              canHint={false}
              coachLevel={settings.coachLevel}
              coachProvider={settings.coachProvider}
              onChangeLevel={(coachLevel) => onUpdateSettings({ coachLevel })}
              onRequestHint={handleHint}
              onSendQuestion={handleAskPuzzleCoach}
              onPreviewLineStep={(step) => setPreviewStep(step)}
              activePreviewStep={previewStep}
            />
          </div>
        )}
      </div>
    </div>
  );
};
