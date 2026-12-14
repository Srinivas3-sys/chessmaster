import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Chess } from 'chess.js';
import type { Arrow } from 'react-chessboard';
import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  RefreshCw,
  ArrowRight,
  Compass,
  RotateCcw,
  FolderOpen,
  MessageSquare,
  List,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  X,
} from 'lucide-react';
import type {
  MoveClassification,
  PieceColor,
  SavedGame,
  UserSettings,
} from '../types/chess';
import { getSampleGames } from '../data/sampleGames';
import {
  analyzeGameWithStockfish,
  buildReviewCoachCommentary,
  parsePgnToSavedGame,
} from '../engine/gameReviewer';
import { askCoachQuestion } from '../coach/coachService';
import type { ValidatedMoveStep } from '../engine/evaluation';
import { loadSavedGames, saveGame } from '../services/storage';
import { computeMaterialFromFen } from '../utils/chessHelpers';
import { soundEngine } from '../utils/sound';
import { ChessBoardPanel } from '../components/board/ChessBoardPanel';
import { EvalBar } from '../components/board/EvalBar';
import { PlayerBar } from '../components/board/PlayerBar';
import { MovesTab } from '../components/game/MovesTab';
import { EvalGraph } from '../components/review/EvalGraph';
import { AccuracySummary } from '../components/review/AccuracySummary';
import { CoachChatPanel, type CoachChatMessage } from '../components/coach/CoachChatPanel';

type ReviewTab = 'review' | 'moves' | 'coach';

interface GameReviewPageProps {
  settings: UserSettings;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
  initialGameId?: string | null;
}

const KEY_MOMENT_TYPES = new Set<MoveClassification>([
  'brilliant',
  'great',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]);

const CLASSIFICATION_STYLES: Record<
  MoveClassification,
  { label: string; symbol: string; bg: string; fg: string }
> = {
  brilliant: { label: 'Brilliant', symbol: '!!', bg: '#1BADA6', fg: '#FFFFFF' },
  great: { label: 'Great Move', symbol: '!', bg: '#5B8BBF', fg: '#FFFFFF' },
  best: { label: 'Best Move', symbol: '★', bg: '#81B64C', fg: '#FFFFFF' },
  excellent: { label: 'Excellent', symbol: '✓', bg: '#96BC4B', fg: '#FFFFFF' },
  good: { label: 'Good', symbol: '✓', bg: '#7FA650', fg: '#FFFFFF' },
  book: { label: 'Book', symbol: '📖', bg: '#A88865', fg: '#FFFFFF' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', bg: '#F7C631', fg: '#1E1C19' },
  mistake: { label: 'Mistake', symbol: '?', bg: '#E6912C', fg: '#FFFFFF' },
  miss: { label: 'Miss', symbol: '✕', bg: '#E06C50', fg: '#FFFFFF' },
  blunder: { label: 'Blunder', symbol: '??', bg: '#CA3431', fg: '#FFFFFF' },
};

const START_FEN = new Chess().fen();

export const GameReviewPage: React.FC<GameReviewPageProps> = ({
  settings,
  onUpdateSettings,
  initialGameId,
}) => {
  const sampleGames = useMemo(() => getSampleGames(), []);
  const [savedGames, setSavedGames] = useState<SavedGame[]>(() => loadSavedGames());

  const allGames = useMemo(() => {
    const map = new Map<string, SavedGame>();
    for (const g of savedGames) map.set(g.id, g);
    for (const s of sampleGames) {
      if (!map.has(s.id)) map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [savedGames, sampleGames]);

  const [activeGame, setActiveGame] = useState<SavedGame>(() => {
    if (initialGameId) {
      const found = allGames.find((g) => g.id === initialGameId);
      if (found) return found;
    }
    return savedGames[0] || sampleGames[0];
  });

  const [currentPly, setCurrentPly] = useState<number>(() =>
    activeGame.moves.length > 0 ? 1 : 0,
  );
  const [orientation, setOrientation] = useState<PieceColor>(activeGame.playerColor || 'w');
  const [activeTab, setActiveTab] = useState<ReviewTab>('review');

  // Analysis progress
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisProgress, setAnalysisProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const abortRef = useRef<boolean>(false);

  // Interactive Review states
  const [showBestMoveArrow, setShowBestMoveArrow] = useState<boolean>(false);
  const [retryMode, setRetryMode] = useState<boolean>(false);
  const [retryFeedback, setRetryFeedback] = useState<{
    status: 'idle' | 'success' | 'wrong';
    message: string;
  }>({ status: 'idle', message: '' });

  // Game Picker / PGN import modal
  const [showGamePicker, setShowGamePicker] = useState<boolean>(false);
  const [pgnInput, setPgnInput] = useState<string>('');
  const [pgnError, setPgnError] = useState<string>('');

  // Coach Q&A state for Review
  const [coachMessages, setCoachMessages] = useState<CoachChatMessage[]>([
    {
      id: 'review-coach-welcome',
      role: 'coach',
      title: 'Review Coach',
      text: 'Ask me about any move in this game ("What is the plan?", "Why not ...?") or click move chips to explore lines on the board.',
      source: 'engine',
    },
  ]);
  const [coachLoading, setCoachLoading] = useState<boolean>(false);
  const [previewStep, setPreviewStep] = useState<ValidatedMoveStep | null>(null);

  // Switch if initialGameId prop changes
  useEffect(() => {
    if (!initialGameId) return;
    const found = allGames.find((g) => g.id === initialGameId);
    if (found && found.id !== activeGame.id) {
      setActiveGame(found);
      setCurrentPly(found.moves.length > 0 ? 1 : 0);
      setOrientation(found.playerColor || 'w');
    }
  }, [initialGameId, allGames, activeGame.id]);

  // Run Stockfish review automatically if activeGame hasn't been reviewed yet
  useEffect(() => {
    const alreadyReviewed =
      activeGame.whiteAccuracy !== undefined &&
      activeGame.moves.every((m) => m.classification !== undefined);

    if (alreadyReviewed || activeGame.moves.length === 0) {
      setIsAnalyzing(false);
      return;
    }

    abortRef.current = false;
    setIsAnalyzing(true);
    setAnalysisProgress({ done: 0, total: activeGame.moves.length });

    const targetGame = activeGame;
    analyzeGameWithStockfish(
      targetGame,
      (done, total) => {
        if (!abortRef.current) {
          setAnalysisProgress({ done, total });
        }
      },
      () => abortRef.current,
    ).then((reviewed) => {
      if (abortRef.current) return;
      setIsAnalyzing(false);
      setActiveGame(reviewed);
      saveGame(reviewed);
      setSavedGames(loadSavedGames());
    });

    return () => {
      abortRef.current = true;
    };
  }, [activeGame.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset Retry & Preview when ply changes
  useEffect(() => {
    setRetryMode(false);
    setRetryFeedback({ status: 'idle', message: '' });
    setPreviewStep(null);
  }, [currentPly, activeGame.id]);

  const currentMove = useMemo(() => {
    if (currentPly <= 0) return null;
    return activeGame.moves[currentPly - 1] || null;
  }, [activeGame.moves, currentPly]);

  // Board FEN: if retryMode is active, show fenBefore the move! If previewStep, show previewStep.fenAfter!
  const baseFen = useMemo(() => {
    if (retryMode && currentMove) return currentMove.fenBefore;
    if (currentPly <= 0) return START_FEN;
    return currentMove ? currentMove.fenAfter : START_FEN;
  }, [retryMode, currentMove, currentPly]);

  const displayedFen = previewStep ? previewStep.fenAfter : baseFen;

  const lastMoveHighlight = useMemo(() => {
    if (previewStep) return { from: previewStep.from, to: previewStep.to };
    if (retryMode) {
      const prevMove = currentPly >= 2 ? activeGame.moves[currentPly - 2] : null;
      return prevMove ? { from: prevMove.from, to: prevMove.to } : null;
    }
    if (!currentMove) return null;
    return { from: currentMove.from, to: currentMove.to };
  }, [previewStep, retryMode, currentPly, activeGame.moves, currentMove]);

  const boardArrows: Arrow[] = useMemo(() => {
    if (previewStep) {
      return [
        {
          startSquare: previewStep.from,
          endSquare: previewStep.to,
          color: 'rgba(129, 182, 76, 0.94)',
        },
      ];
    }
    if (showBestMoveArrow && currentMove?.bestMoveUci && currentMove.bestMoveUci.length >= 4) {
      return [
        {
          startSquare: currentMove.bestMoveUci.slice(0, 2),
          endSquare: currentMove.bestMoveUci.slice(2, 4),
          color: 'rgba(129, 182, 76, 0.94)',
        },
      ];
    }
    return [];
  }, [previewStep, showBestMoveArrow, currentMove]);

  const classificationBadge = useMemo(() => {
    if (retryMode || previewStep || !currentMove?.classification) return null;
    return { square: currentMove.to, classification: currentMove.classification };
  }, [retryMode, previewStep, currentMove]);

  const evalCp = currentMove?.evalCp ?? 15;
  const evalMate = currentMove?.evalMate;
  const material = useMemo(() => computeMaterialFromFen(displayedFen), [displayedFen]);

  const commentary = useMemo(
    () => buildReviewCoachCommentary(currentMove, activeGame.openingName),
    [currentMove, activeGame.openingName],
  );

  // Jump to Next Key Moment
  const handleNextKeyMoment = useCallback(() => {
    if (activeGame.moves.length === 0) return;
    for (let idx = currentPly; idx < activeGame.moves.length; idx++) {
      const cls = activeGame.moves[idx].classification;
      if (cls && KEY_MOMENT_TYPES.has(cls)) {
        setCurrentPly(idx + 1);
        return;
      }
    }
    // Wrap from beginning if none ahead
    for (let idx = 0; idx < currentPly - 1; idx++) {
      const cls = activeGame.moves[idx].classification;
      if (cls && KEY_MOMENT_TYPES.has(cls)) {
        setCurrentPly(idx + 1);
        return;
      }
    }
    // Fallback: advance 1 move
    setCurrentPly((p) => Math.min(activeGame.moves.length, p + 1));
  }, [activeGame.moves, currentPly]);

  // Retry move handler
  const handleRetryMove = (
    from: string,
    to: string,
    promotion?: 'q' | 'n' | 'r' | 'b',
  ): boolean => {
    if (!retryMode || !currentMove) return false;
    const chess = new Chess(currentMove.fenBefore);
    let mv;
    try {
      mv = chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!mv) return false;

    const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    if (uci === currentMove.bestMoveUci) {
      soundEngine.playSuccess();
      setRetryFeedback({
        status: 'success',
        message: `Spot on! ${mv.san} is Stockfish's top move.`,
      });
      setShowBestMoveArrow(true);
      setTimeout(() => setRetryMode(false), 1200);
      return true;
    }

    soundEngine.playError();
    setRetryFeedback({
      status: 'wrong',
      message: `${mv.san} isn't the best move. Try another move or click "Show Best Move".`,
    });
    return false;
  };

  const handleAskReviewCoach = async (question: string) => {
    setCoachMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: question },
    ]);
    setCoachLoading(true);
    try {
      const reply = await askCoachQuestion({
        fen: baseFen,
        moveHistorySans: activeGame.moves.slice(0, currentPly).map((m) => m.san),
        question,
        level: settings.coachLevel,
        provider: settings.coachProvider,
        ollamaUrl: settings.ollamaUrl,
        ollamaModel: settings.ollamaModel,
      });
      setCoachMessages((prev) => [
        ...prev,
        {
          id: `c-${Date.now()}`,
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

  const handleImportPgn = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePgnToSavedGame(pgnInput.trim());
    if (!parsed) {
      setPgnError('Could not parse PGN. Please paste standard SAN moves or PGN text.');
      return;
    }
    setPgnError('');
    setPgnInput('');
    saveGame(parsed);
    setSavedGames(loadSavedGames());
    setActiveGame(parsed);
    setCurrentPly(parsed.moves.length > 0 ? 1 : 0);
    setShowGamePicker(false);
  };

  const renderBar = (isTop: boolean) => {
    const sideColor: PieceColor = isTop
      ? orientation === 'w'
        ? 'b'
        : 'w'
      : orientation;
    const isWhite = sideColor === 'w';
    const captured = isWhite ? material.capturedByWhite : material.capturedByBlack;
    const adv = isWhite ? material.advantage : -material.advantage;

    return (
      <PlayerBar
        name={isWhite ? activeGame.whiteName : activeGame.blackName}
        rating={isWhite ? activeGame.whiteRating : activeGame.blackRating}
        avatarEmoji={isWhite ? '♔' : '♚'}
        avatarBg={isWhite ? '#4E7827' : '#3D7A8A'}
        capturedPieces={captured}
        materialAdvantage={adv}
        hasClock={false}
        isActiveTurn={false}
      />
    );
  };

  const clsMeta = currentMove?.classification
    ? CLASSIFICATION_STYLES[currentMove.classification]
    : null;

  return (
    <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-4 px-2 sm:px-5 py-3 pb-24 md:pb-4 min-h-full lg:h-screen lg:overflow-hidden">
      {/* Left/Center Column: EvalBar + PlayerBars + Board */}
      <div className="flex items-stretch justify-center gap-2.5 w-full lg:w-auto">
        <div className="hidden sm:flex flex-col items-center py-11">
          <EvalBar
            cp={evalCp}
            mate={evalMate}
            orientation={orientation}
            visible={settings.showEvalBar}
          />
        </div>

        <div className="flex flex-col justify-center w-full max-w-[min(94vw,640px)] lg:w-[min(56vw,calc(100vh-146px))] lg:max-w-[740px]">
          {renderBar(true)}

          <div className="relative">
            <ChessBoardPanel
              boardId="review-board"
              fen={displayedFen}
              orientation={orientation}
              boardTheme={settings.boardTheme}
              showCoordinates={settings.showCoordinates}
              highlightLegalMoves={settings.highlightLegalMoves}
              animationSpeedMs={settings.animationSpeedMs}
              interactive={retryMode}
              playerColor={retryMode && currentMove ? currentMove.color : undefined}
              allowPremoves={false}
              lastMove={lastMoveHighlight}
              customArrows={boardArrows}
              classificationBadge={classificationBadge}
              onMove={handleRetryMove}
            />

            {/* Retry Banner Overlay */}
            {retryMode && (
              <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full bg-[#262421]/95 px-4 py-1.5 text-xs font-bold text-white shadow-xl border border-[#81B64C]">
                <span>
                  Find the best move for {currentMove?.color === 'w' ? 'White' : 'Black'}!
                </span>
                <button
                  type="button"
                  onClick={() => setRetryMode(false)}
                  className="rounded-full bg-[#3C3A37] p-0.5 hover:bg-[#4F4C48] cursor-pointer"
                  aria-label="Exit retry mode"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Retry Feedback Pill */}
            {retryFeedback.status !== 'idle' && (
              <div
                className={`absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shadow-2xl cm-animate-in ${
                  retryFeedback.status === 'success'
                    ? 'bg-[#81B64C] text-white'
                    : 'bg-[#CA3431] text-white'
                }`}
              >
                {retryFeedback.status === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{retryFeedback.message}</span>
              </div>
            )}
          </div>

          {renderBar(false)}
        </div>
      </div>

      {/* Right Panel: Game Review Panel */}
      <div className="flex flex-col w-full max-w-[min(94vw,640px)] lg:w-[390px] xl:w-[420px] lg:h-[calc(100vh-24px)] rounded-xl bg-[#262421] border border-[#3A3733]/80 shadow-2xl overflow-hidden shrink-0">
        {/* Top Tabs + Switch Game button */}
        <div className="flex items-center border-b border-[#3A3733]/80 bg-[#1F1D1A]">
          <div className="grid grid-cols-3 flex-1">
            {[
              { id: 'review' as ReviewTab, label: 'Review', icon: ShieldCheck },
              { id: 'moves' as ReviewTab, label: 'Moves', icon: List },
              { id: 'coach' as ReviewTab, label: 'Coach', icon: MessageSquare },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex items-center justify-center gap-1.5 py-2.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    active ? 'text-white bg-[#262421]' : 'text-[#BABABA] hover:text-white hover:bg-[#2C2A26]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#81B64C]' : ''}`} />
                  <span>{tab.label}</span>
                  {active && <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#81B64C]" />}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowGamePicker(true)}
            className="flex items-center gap-1 px-3 py-2.5 text-xs font-bold text-[#A3D160] hover:bg-[#3C3A37] border-l border-[#3A3733]/70 cursor-pointer shrink-0"
            title="Switch game or import PGN"
          >
            <FolderOpen className="h-4 w-4" />
            <span className="hidden sm:inline">Games</span>
          </button>
        </div>

        {/* Analysis Progress Bar if analyzing */}
        {isAnalyzing && (
          <div className="bg-[#1F1D1A] px-3.5 py-2 border-b border-[#3A3733]/70 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-white">
              <span className="flex items-center gap-1.5 text-[#A3D160]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Running Stockfish Game Review...
              </span>
              <span className="tabular-nums text-[#BABABA]">
                {analysisProgress.done} / {analysisProgress.total}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#312E2B] overflow-hidden">
              <div
                className="h-full bg-[#81B64C] transition-all duration-200"
                style={{
                  width: `${
                    analysisProgress.total > 0
                      ? Math.round((analysisProgress.done / analysisProgress.total) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Tab Body */}
        <div className="flex-1 min-h-[260px] overflow-y-auto flex flex-col">
          {activeTab === 'review' && (
            <div className="p-3 space-y-3 flex-1">
              {/* Coach Avatar + Speech Bubble */}
              <div className="flex items-start gap-2.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3D7A8A] text-xl shadow-inner ring-1 ring-white/10">
                  🎓
                </div>
                <div className="relative flex-1 rounded-xl rounded-tl-sm bg-[#1F1D1A] border border-[#3A3733]/80 p-3 shadow">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-extrabold text-white truncate">
                      {commentary.headline}
                    </span>
                    {clsMeta && (
                      <span
                        className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold"
                        style={{ backgroundColor: clsMeta.bg, color: clsMeta.fg }}
                      >
                        {clsMeta.symbol} {clsMeta.label}
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-[#D8D6D2]">{commentary.body}</p>
                </div>
              </div>

              {/* Clickable Evaluation Graph */}
              <EvalGraph
                moves={activeGame.moves}
                currentPly={currentPly}
                onSelectPly={(ply) => setCurrentPly(ply)}
              />

              {/* Accuracy + 10-Category Breakdown */}
              <AccuracySummary
                whiteName={activeGame.whiteName}
                blackName={activeGame.blackName}
                whiteAccuracy={activeGame.whiteAccuracy}
                blackAccuracy={activeGame.blackAccuracy}
                moves={activeGame.moves}
              />
            </div>
          )}

          {activeTab === 'moves' && (
            <MovesTab
              moves={activeGame.moves}
              currentPly={currentPly}
              onSelectPly={(ply) => setCurrentPly(ply)}
              openingEco="ECO"
              openingName={activeGame.openingName}
              statusMessage={`${activeGame.whiteName} vs ${activeGame.blackName} • ${activeGame.result.label}`}
            />
          )}

          {activeTab === 'coach' && (
            <CoachChatPanel
              messages={coachMessages}
              loading={coachLoading}
              hintStep={0}
              canHint={false}
              coachLevel={settings.coachLevel}
              coachProvider={settings.coachProvider}
              onChangeLevel={(coachLevel) => onUpdateSettings({ coachLevel })}
              onRequestHint={() => {}}
              onSendQuestion={handleAskReviewCoach}
              onPreviewLineStep={(step) => setPreviewStep(step)}
              activePreviewStep={previewStep}
            />
          )}
        </div>

        {/* Review Footer Controls */}
        <div className="border-t border-[#3A3733]/80 bg-[#211F1C] p-3 space-y-2.5">
          {/* Show Best Move + Retry + Navigation */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowBestMoveArrow((v) => !v)}
              disabled={!currentMove?.bestMoveUci}
              className={`cm-btn-dark flex items-center justify-center gap-1.5 py-2 text-xs cursor-pointer ${
                showBestMoveArrow ? 'ring-1 ring-[#81B64C] text-[#A3D160]' : ''
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>{showBestMoveArrow ? 'Hide Best Move' : 'Show Best Move'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!currentMove) return;
                setRetryMode((v) => !v);
                setRetryFeedback({ status: 'idle', message: '' });
              }}
              disabled={!currentMove || isAnalyzing}
              className={`cm-btn-dark flex items-center justify-center gap-1.5 py-2 text-xs cursor-pointer ${
                retryMode ? 'ring-1 ring-[#F7C631] text-[#F7C631]' : ''
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{retryMode ? 'Cancel Retry' : 'Retry'}</span>
            </button>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPly(0)}
              disabled={currentPly <= 0}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              aria-label="Start of game"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPly((p) => Math.max(0, p - 1))}
              disabled={currentPly <= 0}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              aria-label="Previous move"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPly((p) => Math.min(activeGame.moves.length, p + 1))}
              disabled={currentPly >= activeGame.moves.length}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              aria-label="Next move"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPly(activeGame.moves.length)}
              disabled={currentPly >= activeGame.moves.length}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              aria-label="End of game"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              title="Flip board"
              aria-label="Flip board"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          {/* Primary Green CTA: Next Key Moment */}
          <button
            type="button"
            onClick={handleNextKeyMoment}
            disabled={activeGame.moves.length === 0 || isAnalyzing}
            className="cm-btn-green w-full py-2.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Next Key Moment</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Game Picker / PGN Import Modal */}
      {showGamePicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Select Game for Review"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[#262421] border border-[#3A3733] shadow-2xl overflow-hidden cm-animate-in">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#3A3733] bg-[#1F1D1A]">
              <h2 className="text-base font-extrabold text-white">
                Select Saved Game or Import PGN
              </h2>
              <button
                type="button"
                onClick={() => setShowGamePicker(false)}
                className="rounded-lg p-1 text-[#BABABA] hover:bg-[#3C3A37] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#BABABA]">
                  Your Games &amp; Featured Classics
                </div>
                {allGames.map((g) => {
                  const selected = g.id === activeGame.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setActiveGame(g);
                        setCurrentPly(g.moves.length > 0 ? 1 : 0);
                        setOrientation(g.playerColor || 'w');
                        setShowGamePicker(false);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg p-3 text-left border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#3C3A37] border-[#81B64C]'
                          : 'bg-[#1F1D1A] border-[#3A3733]/70 hover:bg-[#32302C]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {g.whiteName} ({g.whiteRating}) vs {g.blackName} ({g.blackRating})
                        </div>
                        <div className="text-xs text-[#BABABA] truncate">
                          {g.openingName} • {g.moves.length} plies • {g.result.label}
                        </div>
                      </div>
                      {g.whiteAccuracy !== undefined ? (
                        <span className="shrink-0 rounded bg-[#81B64C]/20 px-2 py-0.5 text-[11px] font-bold text-[#A3D160]">
                          Reviewed
                        </span>
                      ) : (
                        <span className="shrink-0 rounded bg-[#3C3A37] px-2 py-0.5 text-[11px] font-semibold text-[#BABABA]">
                          Analyze
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleImportPgn} className="space-y-2 pt-2 border-t border-[#3A3733]">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#BABABA]">
                  Paste PGN to Review
                </label>
                <textarea
                  rows={3}
                  value={pgnInput}
                  onChange={(e) => setPgnInput(e.target.value)}
                  placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ..."
                  className="w-full rounded-lg bg-[#1F1D1A] border border-[#3A3733] p-2.5 text-xs text-white focus:border-[#81B64C] focus:outline-none"
                />
                {pgnError && <p className="text-xs text-[#E57373]">{pgnError}</p>}
                <button
                  type="submit"
                  className="cm-btn-green w-full py-2 text-xs cursor-pointer"
                >
                  Load &amp; Review PGN
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
