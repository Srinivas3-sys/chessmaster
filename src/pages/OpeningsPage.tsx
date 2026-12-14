import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import type { Arrow } from 'react-chessboard';
import {
  Search,
  BookOpen,
  ArrowLeft,
  Compass,
  Brain,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  RefreshCw,
  Award,
  Clock,
} from 'lucide-react';
import openingsData from '../data/openings.json';
import { BOARD_THEMES } from '../data/boardThemes';
import type { PieceColor, UserSettings } from '../types/chess';
import {
  loadOpeningSrs,
  recordOpeningPracticeResult,
  saveLastActivity,
  type OpeningSrsRecord,
} from '../services/storage';
import { soundEngine } from '../utils/sound';
import { ChessBoardPanel } from '../components/board/ChessBoardPanel';

interface OpeningMoveNote {
  san: string;
  idea: string;
}

interface OpeningTrap {
  name: string;
  description: string;
  line: string[];
}

interface OpeningItem {
  id: string;
  eco: string;
  name: string;
  category: 'e4' | 'd4' | 'flank';
  side: PieceColor;
  popularity: number;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  summary: string;
  moves: OpeningMoveNote[];
  plans: {
    white: string[];
    black: string[];
  };
  traps: OpeningTrap[];
}

type LibraryFilter = 'all' | 'e4' | 'd4' | 'flank' | 'due';
type DetailMode = 'overview' | 'learn' | 'practice';

const ALL_OPENINGS = openingsData as OpeningItem[];

function computeLineSnapshots(sans: string[]): {
  fen: string;
  from: string;
  to: string;
  san: string;
}[] {
  const c = new Chess();
  const list: { fen: string; from: string; to: string; san: string }[] = [];
  for (const s of sans) {
    const mv = c.move(s);
    if (!mv) break;
    list.push({ fen: c.fen(), from: mv.from, to: mv.to, san: mv.san });
  }
  return list;
}

interface OpeningsPageProps {
  settings: UserSettings;
}

export const OpeningsPage: React.FC<OpeningsPageProps> = ({ settings }) => {
  const theme = BOARD_THEMES[settings.boardTheme];
  const [srsMap, setSrsMap] = useState<Record<string, OpeningSrsRecord>>(() => loadOpeningSrs());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [selectedOpening, setSelectedOpening] = useState<OpeningItem | null>(null);

  // Detail state
  const [detailMode, setDetailMode] = useState<DetailMode>('overview');
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [overviewPly, setOverviewPly] = useState<number>(0);
  const [activeTrap, setActiveTrap] = useState<OpeningTrap | null>(null);

  // Learn / Practice state
  const [trainPly, setTrainPly] = useState<number>(0);
  const [trainFen, setTrainFen] = useState<string>(new Chess().fen());
  const [trainLastMove, setTrainLastMove] = useState<{ from: string; to: string } | null>(null);
  const [trainMistakes, setTrainMistakes] = useState<number>(0);
  const [trainFeedback, setTrainFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [trainCompleted, setTrainCompleted] = useState<boolean>(false);

  const precomputedFinalFens = useMemo(() => {
    const map: Record<string, string> = {};
    for (const op of ALL_OPENINGS) {
      const snaps = computeLineSnapshots(op.moves.map((m) => m.san));
      map[op.id] = snaps[snaps.length - 1]?.fen || new Chess().fen();
    }
    return map;
  }, []);

  const filteredOpenings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    return ALL_OPENINGS.filter((op) => {
      if (filter === 'e4' || filter === 'd4' || filter === 'flank') {
        if (op.category !== filter) return false;
      } else if (filter === 'due') {
        const rec = srsMap[op.id];
        if (rec && rec.nextDueAt > now) return false;
      }
      if (!q) return true;
      return (
        op.name.toLowerCase().includes(q) ||
        op.eco.toLowerCase().includes(q) ||
        op.summary.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, filter, srsMap]);

  const activeLineSnapshots = useMemo(() => {
    if (!selectedOpening) return [];
    const sans = activeTrap ? activeTrap.line : selectedOpening.moves.map((m) => m.san);
    return computeLineSnapshots(sans);
  }, [selectedOpening, activeTrap]);

  const openDetail = (op: OpeningItem, initialMode: DetailMode = 'overview') => {
    setSelectedOpening(op);
    setOrientation(op.side);
    setActiveTrap(null);
    setDetailMode(initialMode);
    const snaps = computeLineSnapshots(op.moves.map((m) => m.san));
    setOverviewPly(snaps.length);
    saveLastActivity({
      section: 'openings',
      title: `${op.eco} ${op.name}`,
      subtitle: `${initialMode === 'practice' ? 'Practicing' : 'Studying'} opening repertoire`,
      timestamp: Date.now(),
    });
  };

  // Start Learn or Practice mode cleanly
  const startTrainingMode = useCallback(
    (op: OpeningItem, mode: 'learn' | 'practice') => {
      setDetailMode(mode);
      setActiveTrap(null);
      setOrientation(op.side);
      setTrainMistakes(0);
      setTrainCompleted(false);
      setTrainFeedback(null);

      const chess = new Chess();
      // If learner plays Black, auto-play White's 1st move!
      if (op.side === 'b' && op.moves.length > 0) {
        const mv = chess.move(op.moves[0].san);
        setTrainPly(1);
        setTrainFen(chess.fen());
        setTrainLastMove(mv ? { from: mv.from, to: mv.to } : null);
      } else {
        setTrainPly(0);
        setTrainFen(chess.fen());
        setTrainLastMove(null);
      }
    },
    [],
  );

  // Reset training when switching mode tabs
  useEffect(() => {
    if (!selectedOpening) return;
    if (detailMode === 'learn' || detailMode === 'practice') {
      startTrainingMode(selectedOpening, detailMode);
    }
  }, [detailMode, selectedOpening, startTrainingMode]);

  const handleTrainingMove = (
    from: string,
    to: string,
    promotion?: 'q' | 'n' | 'r' | 'b',
  ): boolean => {
    if (!selectedOpening || detailMode === 'overview' || trainCompleted) return false;
    const expectedNote = selectedOpening.moves[trainPly];
    if (!expectedNote) return false;

    const chess = new Chess(trainFen);
    let mv;
    try {
      mv = chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!mv) return false;

    if (mv.san !== expectedNote.san) {
      soundEngine.playError();
      setTrainMistakes((m) => m + 1);
      setTrainFeedback({
        type: 'error',
        text: `Expected ${expectedNote.san} (${expectedNote.idea})`,
      });
      return false;
    }

    // Correct move!
    soundEngine.playMove();
    setTrainFen(chess.fen());
    setTrainLastMove({ from: mv.from, to: mv.to });
    setTrainFeedback({
      type: 'success',
      text: `${mv.san}: ${expectedNote.idea}`,
    });

    const nextPly = trainPly + 1;
    if (nextPly >= selectedOpening.moves.length) {
      setTrainPly(nextPly);
      setTrainCompleted(true);
      soundEngine.playSuccess();
      if (detailMode === 'practice') {
        const updatedSrs = recordOpeningPracticeResult(selectedOpening.id, trainMistakes);
        setSrsMap(updatedSrs);
      }
      return true;
    }

    // Auto-play opponent's next move in the repertoire line
    setTrainPly(nextPly);
    const oppNote = selectedOpening.moves[nextPly];
    window.setTimeout(() => {
      const oppChess = new Chess(chess.fen());
      const oppMv = oppChess.move(oppNote.san);
      if (oppMv) {
        soundEngine.playMove();
        setTrainFen(oppChess.fen());
        setTrainLastMove({ from: oppMv.from, to: oppMv.to });
        const afterOppPly = nextPly + 1;
        setTrainPly(afterOppPly);
        if (afterOppPly >= selectedOpening.moves.length) {
          setTrainCompleted(true);
          soundEngine.playSuccess();
          if (detailMode === 'practice') {
            const updatedSrs = recordOpeningPracticeResult(selectedOpening.id, trainMistakes);
            setSrsMap(updatedSrs);
          }
        }
      }
    }, 320);

    return true;
  };

  // Compute Learn arrow or Practice mistake correction arrow
  const trainingArrows: Arrow[] = useMemo(() => {
    if (!selectedOpening || trainCompleted) return [];
    const shouldShowArrow =
      detailMode === 'learn' || (detailMode === 'practice' && trainFeedback?.type === 'error');
    if (!shouldShowArrow) return [];
    const expected = selectedOpening.moves[trainPly];
    if (!expected) return [];
    const c = new Chess(trainFen);
    const mv = c.move(expected.san);
    if (!mv) return [];
    return [
      {
        startSquare: mv.from,
        endSquare: mv.to,
        color: detailMode === 'learn' ? 'rgba(129, 182, 76, 0.92)' : 'rgba(247, 198, 49, 0.92)',
      },
    ];
  }, [selectedOpening, detailMode, trainCompleted, trainFeedback, trainPly, trainFen]);

  // ---------- RENDER LIBRARY VIEW ----------
  if (!selectedOpening) {
    const masteredCount = Object.values(srsMap).filter((r) => r.mastered).length;

    return (
      <div className="mx-auto max-w-[1220px] px-4 py-6 sm:px-6 lg:px-8 pb-24 md:pb-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              Openings Repertoire Library
            </h1>
            <p className="mt-1 text-sm text-[#BABABA]">
              CC0 ECO openings with move-by-move ideas, plans, traps, and spaced-repetition practice.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-[#262421] px-4 py-2 border border-[#3A3733]/70">
            <Award className="h-5 w-5 text-[#81B64C]" />
            <span className="text-sm font-bold text-white tabular-nums">
              {masteredCount} / {ALL_OPENINGS.length} Mastered
            </span>
          </div>
        </div>

        {/* Search + Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8E8B86]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search opening name or ECO code (e.g. Sicilian, C53, D06)..."
              className="w-full rounded-xl bg-[#262421] border border-[#3A3733] pl-9 pr-3.5 py-2.5 text-sm text-white placeholder:text-[#7E7B76] focus:border-[#81B64C] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all' as LibraryFilter, label: 'All' },
              { id: 'e4' as LibraryFilter, label: '1. e4' },
              { id: 'd4' as LibraryFilter, label: '1. d4' },
              { id: 'flank' as LibraryFilter, label: 'Flank' },
              { id: 'due' as LibraryFilter, label: 'Due for Review' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#81B64C] text-white'
                    : 'bg-[#262421] text-[#BABABA] hover:bg-[#3C3A37] hover:text-white border border-[#3A3733]/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Opening Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOpenings.map((op) => {
            const srs = srsMap[op.id];
            const isMastered = Boolean(srs?.mastered);
            const isDue = !srs || srs.nextDueAt <= Date.now();
            const finalFen = precomputedFinalFens[op.id];

            return (
              <div
                key={op.id}
                onClick={() => openDetail(op, 'overview')}
                className="group rounded-xl bg-[#262421] border border-[#3A3733]/70 hover:border-[#81B64C]/70 hover:bg-[#2E2C28] p-4 transition-all cursor-pointer flex flex-col gap-3 shadow-lg"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-24 h-24 shrink-0 rounded-md overflow-hidden ring-1 ring-black/40">
                    <Chessboard
                      options={{
                        id: `mini-${op.id}`,
                        position: finalFen,
                        boardOrientation: op.side === 'w' ? 'white' : 'black',
                        allowDragging: false,
                        showNotation: false,
                        lightSquareStyle: { backgroundColor: theme.lightSquare },
                        darkSquareStyle: { backgroundColor: theme.darkSquare },
                      }}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="rounded bg-[#3C3A37] px-1.5 py-0.5 text-[10px] font-extrabold text-[#A3D160]">
                        {op.eco}
                      </span>
                      {isMastered ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#81B64C]">
                          <CheckCircle2 className="h-3 w-3" /> Mastered
                        </span>
                      ) : isDue ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#F7C631]">
                          <Clock className="h-3 w-3" /> Ready
                        </span>
                      ) : null}
                    </div>

                    <h2 className="mt-1 text-sm font-extrabold text-white leading-snug group-hover:text-[#A3D160] transition-colors">
                      {op.name}
                    </h2>

                    <div className="mt-1.5 flex items-center gap-2 text-[11px] font-semibold text-[#BABABA]">
                      <span>{op.side === 'w' ? '♔ White' : '♚ Black'}</span>
                      <span>•</span>
                      <span>{op.level}</span>
                    </div>

                    {/* Popularity bar */}
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 flex-1 rounded-full bg-[#181614] overflow-hidden">
                        <div
                          className="h-full bg-[#81B64C]"
                          style={{ width: `${op.popularity}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-[#BABABA] tabular-nums">
                        {op.popularity}% pop.
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#BABABA] line-clamp-2 leading-relaxed">{op.summary}</p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- RENDER OPENING DETAIL VIEW ----------
  const displayedFen =
    detailMode === 'overview'
      ? overviewPly === 0
        ? new Chess().fen()
        : activeLineSnapshots[overviewPly - 1]?.fen || new Chess().fen()
      : trainFen;

  const displayedLastMove =
    detailMode === 'overview'
      ? overviewPly > 0 && activeLineSnapshots[overviewPly - 1]
        ? {
            from: activeLineSnapshots[overviewPly - 1].from,
            to: activeLineSnapshots[overviewPly - 1].to,
          }
        : null
      : trainLastMove;

  const activeOverviewNote =
    !activeTrap && overviewPly > 0 ? selectedOpening.moves[overviewPly - 1] : null;

  return (
    <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-4 px-2 sm:px-5 py-3 pb-24 md:pb-4 min-h-full lg:h-screen lg:overflow-hidden">
      {/* Left: Board */}
      <div className="flex flex-col justify-center w-full max-w-[min(94vw,640px)] lg:w-[min(56vw,calc(100vh-110px))] lg:max-w-[740px]">
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-[#262421] px-3 py-2 border border-[#3A3733]/70">
          <button
            type="button"
            onClick={() => setSelectedOpening(null)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#BABABA] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Library</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="rounded bg-[#3C3A37] px-1.5 py-0.5 text-[10px] font-extrabold text-[#A3D160]">
              {selectedOpening.eco}
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-white truncate">
              {selectedOpening.name}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            className="rounded-md bg-[#3C3A37] hover:bg-[#4F4C48] p-1.5 text-white cursor-pointer"
            title="Flip board"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="relative">
          <ChessBoardPanel
            boardId={`opening-${selectedOpening.id}`}
            fen={displayedFen}
            orientation={orientation}
            boardTheme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            highlightLegalMoves={settings.highlightLegalMoves}
            animationSpeedMs={settings.animationSpeedMs}
            interactive={detailMode !== 'overview' && !trainCompleted}
            playerColor={selectedOpening.side}
            allowPremoves={false}
            lastMove={displayedLastMove}
            customArrows={trainingArrows}
            onMove={handleTrainingMove}
          />

          {trainFeedback && detailMode !== 'overview' && (
            <div
              className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold shadow-2xl max-w-[90%] cm-animate-in ${
                trainFeedback.type === 'success'
                  ? 'bg-[#81B64C] text-white'
                  : 'bg-[#CA3431] text-white'
              }`}
            >
              {trainFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate">{trainFeedback.text}</span>
            </div>
          )}
        </div>
      </div>

      {/* Right Panel */}
      <div className="flex flex-col w-full max-w-[min(94vw,640px)] lg:w-[400px] xl:w-[430px] lg:h-[calc(100vh-24px)] rounded-xl bg-[#262421] border border-[#3A3733]/80 shadow-2xl overflow-hidden shrink-0">
        {/* Top 3 Mode Tabs */}
        <div className="grid grid-cols-3 border-b border-[#3A3733]/80 bg-[#1F1D1A]">
          {[
            { id: 'overview' as DetailMode, label: 'Overview', icon: BookOpen },
            { id: 'learn' as DetailMode, label: 'Learn', icon: Compass },
            { id: 'practice' as DetailMode, label: 'Practice', icon: Brain },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = detailMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDetailMode(tab.id)}
                className={`relative flex items-center justify-center gap-1.5 py-3 text-xs sm:text-sm font-bold cursor-pointer ${
                  active ? 'text-white bg-[#262421]' : 'text-[#BABABA] hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#81B64C]' : ''}`} />
                <span>{tab.label}</span>
                {active && <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#81B64C]" />}
              </button>
            );
          })}
        </div>

        {/* Mode Content */}
        {detailMode === 'overview' ? (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* Interactive Move Strip */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#BABABA]">
                    {activeTrap ? `Trap: ${activeTrap.name}` : 'Main Line Moves'}
                  </span>
                  {activeTrap && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTrap(null);
                        setOverviewPly(selectedOpening.moves.length);
                      }}
                      className="text-[11px] font-bold text-[#A3D160] hover:underline cursor-pointer"
                    >
                      Back to Main Line
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1 rounded-lg bg-[#1F1D1A] p-2 border border-[#3A3733]/70">
                  {activeLineSnapshots.map((snap, idx) => {
                    const ply = idx + 1;
                    const moveNum = Math.ceil(ply / 2);
                    const prefix = ply % 2 === 1 ? `${moveNum}.` : '';
                    const active = overviewPly === ply;
                    return (
                      <button
                        key={`${snap.san}-${ply}`}
                        type="button"
                        onClick={() => setOverviewPly(ply)}
                        className={`rounded px-2 py-1 text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#81B64C] text-white'
                            : 'bg-[#2C2A26] text-[#E8E6E3] hover:bg-[#3C3A37]'
                        }`}
                      >
                        {prefix} {snap.san}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Move Idea Card */}
              <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-3">
                <div className="text-xs font-extrabold text-[#A3D160]">
                  {activeTrap
                    ? activeTrap.name
                    : activeOverviewNote
                      ? `Move Idea: ${activeOverviewNote.san}`
                      : 'Opening Summary'}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#E2E0DC]">
                  {activeTrap
                    ? activeTrap.description
                    : activeOverviewNote
                      ? activeOverviewNote.idea
                      : selectedOpening.summary}
                </p>
              </div>

              {/* Typical Plans */}
              <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-3 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
                  Typical Middlegame Plans
                </div>
                <div>
                  <div className="text-[11px] font-bold text-white">♔ White Plans</div>
                  <ul className="mt-1 list-disc list-inside space-y-0.5 text-xs text-[#D6D4D0]">
                    {selectedOpening.plans.white.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#9AAEC9]">♚ Black Plans</div>
                  <ul className="mt-1 list-disc list-inside space-y-0.5 text-xs text-[#D6D4D0]">
                    {selectedOpening.plans.black.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Traps */}
              {selectedOpening.traps.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
                    Common Opening Traps
                  </div>
                  {selectedOpening.traps.map((trap) => (
                    <button
                      key={trap.name}
                      type="button"
                      onClick={() => {
                        setActiveTrap(trap);
                        setOverviewPly(trap.line.length);
                      }}
                      className="flex w-full items-start gap-2.5 rounded-xl bg-[#1F1D1A] hover:bg-[#32302C] border border-[#3A3733]/70 p-3 text-left transition-colors cursor-pointer"
                    >
                      <AlertTriangle className="h-4 w-4 text-[#F7C631] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-white">{trap.name}</div>
                        <p className="mt-0.5 text-[11px] text-[#BABABA]">{trap.description}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Step controls + Learn/Practice quick launch */}
            <div className="border-t border-[#3A3733]/80 bg-[#211F1C] p-3 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOverviewPly((p) => Math.max(0, p - 1))}
                  disabled={overviewPly <= 0}
                  className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setOverviewPly((p) => Math.min(activeLineSnapshots.length, p + 1))
                  }
                  disabled={overviewPly >= activeLineSnapshots.length}
                  className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => startTrainingMode(selectedOpening, 'learn')}
                  className="cm-btn-dark py-2.5 text-xs cursor-pointer"
                >
                  Guided Learn
                </button>
                <button
                  type="button"
                  onClick={() => startTrainingMode(selectedOpening, 'practice')}
                  className="cm-btn-green py-2.5 text-xs cursor-pointer"
                >
                  Practice From Memory
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Learn & Practice Modes */
          <div className="flex-1 flex flex-col justify-between p-4 space-y-4">
            <div className="space-y-4">
              <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#A3D160]">
                    {detailMode === 'learn' ? 'Guided Walk-Through' : 'Memory Practice (SRS)'}
                  </span>
                  <span className="text-xs font-bold text-[#BABABA] tabular-nums">
                    Step {Math.min(trainPly + 1, selectedOpening.moves.length)} /{' '}
                    {selectedOpening.moves.length}
                  </span>
                </div>

                <div className="h-1.5 w-full rounded-full bg-[#312E2B] overflow-hidden">
                  <div
                    className="h-full bg-[#81B64C] transition-all duration-200"
                    style={{
                      width: `${Math.round((trainPly / selectedOpening.moves.length) * 100)}%`,
                    }}
                  />
                </div>

                {!trainCompleted ? (
                  <p className="pt-1 text-xs leading-relaxed text-[#E2E0DC]">
                    {detailMode === 'learn'
                      ? `Follow the green arrow to play ${selectedOpening.moves[trainPly]?.san}: ${selectedOpening.moves[trainPly]?.idea}`
                      : `Play ${selectedOpening.side === 'w' ? 'White' : 'Black'}'s next repertoire move from memory. Mistakes: ${trainMistakes}`}
                  </p>
                ) : (
                  <div className="pt-2 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-[#A3D160]">
                      <CheckCircle2 className="h-5 w-5" />
                      <span>Line Complete!</span>
                    </div>
                    <p className="text-xs text-[#BABABA]">
                      {detailMode === 'practice'
                        ? trainMistakes === 0
                          ? 'Flawless recall! Spaced repetition interval increased and marked Mastered.'
                          : `Completed with ${trainMistakes} mistake(s). Scheduled for earlier SRS review.`
                        : 'Great job walking through the line! Ready to test your recall in Practice mode?'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => startTrainingMode(selectedOpening, detailMode)}
                className="cm-btn-dark w-full py-2.5 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restart {detailMode === 'learn' ? 'Walk-Through' : 'Practice'}</span>
              </button>

              {detailMode === 'learn' && (
                <button
                  type="button"
                  onClick={() => startTrainingMode(selectedOpening, 'practice')}
                  className="cm-btn-green w-full py-2.5 text-sm cursor-pointer"
                >
                  Switch to Practice Mode
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
