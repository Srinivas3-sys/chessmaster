import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Chess } from 'chess.js';
import type { Arrow } from 'react-chessboard';
import {
  Microscope,
  MessageSquare,
  Download,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  RefreshCw,
  RotateCcw,
  Copy,
  Check,
  Search,
  Loader2,
  ShieldCheck,
  BookOpen,
  Cpu,
} from 'lucide-react';
import type { EngineEvaluation, PieceColor, UserSettings } from '../types/chess';
import { stockfishService } from '../engine/stockfishWorker';
import { uciLineToSanSteps, type ValidatedMoveStep } from '../engine/evaluation';
import { askCoachQuestion } from '../coach/coachService';
import { detectOpeningFromSans } from '../data/openingNames';
import {
  addMoveToTree,
  createMoveTree,
  exportMoveTreePgn,
  getMainlineLastId,
  getPathToNode,
  importPgnToMoveTree,
  type MoveTree,
  type MoveTreeNode,
} from '../utils/moveTree';
import {
  fetchChessComGames,
  fetchLichessGames,
  importedSummaryToSavedGame,
  type ImportedGameSummary,
} from '../services/externalImport';
import { saveGame } from '../services/storage';
import { computeMaterialFromFen, formatEvalScore } from '../utils/chessHelpers';
import { soundEngine } from '../utils/sound';
import { ChessBoardPanel } from '../components/board/ChessBoardPanel';
import { EvalBar } from '../components/board/EvalBar';
import { CoachChatPanel, type CoachChatMessage } from '../components/coach/CoachChatPanel';

type AnalysisTab = 'analysis' | 'import' | 'coach';

interface AnalysisPageProps {
  settings: UserSettings;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
  onOpenReviewForGame: (gameId: string) => void;
}

export const AnalysisPage: React.FC<AnalysisPageProps> = ({
  settings,
  onUpdateSettings,
  onOpenReviewForGame,
}) => {
  const [tree, setTree] = useState<MoveTree>(() => createMoveTree());
  const [activeNodeId, setActiveNodeId] = useState<string>('root');
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [activeTab, setActiveTab] = useState<AnalysisTab>('analysis');

  // Unlimited Stockfish MultiPV-3 state
  const [engineEnabled, setEngineEnabled] = useState<boolean>(true);
  const [engineLoading, setEngineLoading] = useState<boolean>(false);
  const [evalData, setEvalData] = useState<EngineEvaluation | null>(null);
  const evalReqIdRef = useRef<number>(0);

  // Import / Export state
  const [fenInput, setFenInput] = useState<string>('');
  const [pgnInput, setPgnInput] = useState<string>('');
  const [importError, setImportError] = useState<string>('');
  const [copiedField, setCopiedField] = useState<'fen' | 'pgn' | null>(null);

  // External username importer (Lichess / Chess.com)
  const [externalSource, setExternalSource] = useState<'lichess' | 'chesscom'>('lichess');
  const [externalUsername, setExternalUsername] = useState<string>('');
  const [externalLoading, setExternalLoading] = useState<boolean>(false);
  const [externalError, setExternalError] = useState<string>('');
  const [externalGames, setExternalGames] = useState<ImportedGameSummary[]>([]);

  // Coach state
  const [coachMessages, setCoachMessages] = useState<CoachChatMessage[]>([
    {
      id: 'analysis-coach-welcome',
      role: 'coach',
      title: 'Analysis Coach',
      text: 'Play any moves or variations for either side! Ask me about threats, plans, or why a specific move works.',
      source: 'engine',
    },
  ]);
  const [coachLoading, setCoachLoading] = useState<boolean>(false);
  const [previewStep, setPreviewStep] = useState<ValidatedMoveStep | null>(null);

  const activeNode = tree.nodes[activeNodeId] || tree.nodes[tree.rootId];
  const baseFen = activeNode.fen;
  const displayedFen = previewStep ? previewStep.fenAfter : baseFen;

  const activePath = useMemo(() => getPathToNode(tree, activeNode.id), [tree, activeNode.id]);
  const opening = useMemo(
    () => detectOpeningFromSans(activePath.map((n) => n.san)),
    [activePath],
  );
  const material = useMemo(() => computeMaterialFromFen(displayedFen), [displayedFen]);

  // Trigger MultiPV-3 Stockfish analysis whenever active FEN changes
  useEffect(() => {
    if (!engineEnabled) {
      setEngineLoading(false);
      return;
    }

    const reqId = ++evalReqIdRef.current;
    setEngineLoading(true);

    stockfishService
      .evaluatePosition(baseFen, { depth: 14, moveTimeMs: 750, multiPV: 3 })
      .then((res) => {
        if (evalReqIdRef.current !== reqId) return;
        setEvalData(res);
        setEngineLoading(false);
      })
      .catch(() => {
        if (evalReqIdRef.current !== reqId) return;
        setEngineLoading(false);
      });
  }, [baseFen, engineEnabled]);

  const engineLinesFormatted = useMemo(() => {
    if (!evalData) return [];
    return evalData.lines.slice(0, 3).map((line) => ({
      multipv: line.multipv,
      scoreLabel: formatEvalScore(line.cp ?? 0, line.mate),
      steps: uciLineToSanSteps(baseFen, line.pv, 6),
    }));
  }, [evalData, baseFen]);

  const boardArrows: Arrow[] = useMemo(() => {
    if (previewStep) {
      return [
        {
          startSquare: previewStep.from,
          endSquare: previewStep.to,
          color: 'rgba(247, 198, 49, 0.92)',
        },
      ];
    }
    if (engineEnabled && evalData?.bestMoveUci && evalData.bestMoveUci.length >= 4) {
      return [
        {
          startSquare: evalData.bestMoveUci.slice(0, 2),
          endSquare: evalData.bestMoveUci.slice(2, 4),
          color: 'rgba(129, 182, 76, 0.9)',
        },
      ];
    }
    return [];
  }, [previewStep, engineEnabled, evalData]);

  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: 'q' | 'n' | 'r' | 'b'): boolean => {
      setPreviewStep(null);
      const res = addMoveToTree(tree, activeNode.id, { from, to, promotion });
      if (!res) return false;
      soundEngine.playMove();
      setTree(res.tree);
      setActiveNodeId(res.nodeId);
      return true;
    },
    [tree, activeNode.id],
  );

  const handlePlayEngineStep = (step: ValidatedMoveStep) => {
    setPreviewStep(null);
    const res = addMoveToTree(tree, activeNode.id, {
      from: step.from,
      to: step.to,
      promotion: step.uci.length > 4 ? (step.uci[4] as 'q' | 'n' | 'r' | 'b') : undefined,
    });
    if (res) {
      soundEngine.playMove();
      setTree(res.tree);
      setActiveNodeId(res.nodeId);
    }
  };

  const handleLoadFen = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const c = new Chess(fenInput.trim());
      setTree(createMoveTree(c.fen()));
      setActiveNodeId('root');
      setImportError('');
      setPreviewStep(null);
      setActiveTab('analysis');
    } catch {
      setImportError('Invalid FEN string. Please double-check the board placement.');
    }
  };

  const handleLoadPgn = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = importPgnToMoveTree(pgnInput.trim());
    if (!parsed) {
      setImportError('Could not parse PGN moves. Ensure valid SAN notation.');
      return;
    }
    setTree(parsed.tree);
    setActiveNodeId(parsed.lastId);
    setImportError('');
    setPreviewStep(null);
    setActiveTab('analysis');
  };

  const handleCopy = (kind: 'fen' | 'pgn') => {
    const value = kind === 'fen' ? baseFen : exportMoveTreePgn(tree);
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(kind);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const handleFetchExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    setExternalError('');
    setExternalLoading(true);
    try {
      const games =
        externalSource === 'lichess'
          ? await fetchLichessGames(externalUsername, 10)
          : await fetchChessComGames(externalUsername, 10);
      setExternalGames(games);
      if (games.length === 0) {
        setExternalError('No public games found for this username.');
      }
    } catch (err) {
      setExternalError(err instanceof Error ? err.message : 'Failed to fetch games.');
    } finally {
      setExternalLoading(false);
    }
  };

  const handleAskAnalysisCoach = async (question: string) => {
    setCoachMessages((prev) => [
      ...prev,
      { id: `au-${Date.now()}`, role: 'user', text: question },
    ]);
    setCoachLoading(true);
    try {
      const reply = await askCoachQuestion({
        fen: baseFen,
        moveHistorySans: activePath.map((n) => n.san),
        question,
        level: settings.coachLevel,
        provider: settings.coachProvider,
        ollamaUrl: settings.ollamaUrl,
        ollamaModel: settings.ollamaModel,
      });
      setCoachMessages((prev) => [
        ...prev,
        {
          id: `ac-${Date.now()}`,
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

  // Recursive variation move tree renderer
  const renderBranch = (nodeId: string, depth = 0): React.ReactNode => {
    const node = tree.nodes[nodeId];
    if (!node || node.children.length === 0) return null;

    const elements: React.ReactNode[] = [];
    let cursorId: string | undefined = nodeId;

    while (cursorId) {
      const parent: MoveTreeNode | undefined = tree.nodes[cursorId];
      if (!parent || parent.children.length === 0) break;

      const mainId: string = parent.children[0];
      const mainChild: MoveTreeNode | undefined = tree.nodes[mainId];
      if (!mainChild) break;

      const isActive = activeNode.id === mainChild.id;
      const showNumber =
        mainChild.color === 'w' ||
        cursorId === tree.rootId ||
        parent.children.length > 1 ||
        depth > 0 && parent.id === nodeId;

      elements.push(
        <button
          key={mainChild.id}
          type="button"
          onClick={() => {
            setPreviewStep(null);
            setActiveNodeId(mainChild.id);
          }}
          className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-xs font-bold tabular-nums cursor-pointer transition-colors ${
            isActive
              ? 'bg-[#81B64C] text-white'
              : depth === 0
                ? 'text-[#E8E6E3] hover:bg-[#3C3A37]'
                : 'text-[#BABABA] hover:bg-[#3C3A37] hover:text-white'
          }`}
        >
          {showNumber && (
            <span className={isActive ? 'text-white/85' : 'text-[#8E8B86]'}>
              {mainChild.moveNumber}
              {mainChild.color === 'w' ? '.' : '...'}
            </span>
          )}
          <span>{mainChild.san}</span>
        </button>,
      );

      // Render alternative variations from parent
      if (parent.children.length > 1) {
        for (let i = 1; i < parent.children.length; i++) {
          const varId = parent.children[i];
          const varNode = tree.nodes[varId];
          if (!varNode) continue;
          const varActive = activeNode.id === varNode.id;
          elements.push(
            <span
              key={`var-${varNode.id}`}
              className="inline-flex flex-wrap items-center gap-1 rounded bg-[#181614] px-1.5 py-0.5 mx-0.5 border border-[#3A3733]/70 text-[11px]"
            >
              <span className="text-[#8E8B86]">(</span>
              <button
                type="button"
                onClick={() => {
                  setPreviewStep(null);
                  setActiveNodeId(varNode.id);
                }}
                className={`rounded px-1 py-0.5 font-bold tabular-nums cursor-pointer ${
                  varActive ? 'bg-[#81B64C] text-white' : 'text-[#BABABA] hover:text-white'
                }`}
              >
                {varNode.moveNumber}
                {varNode.color === 'w' ? '.' : '...'} {varNode.san}
              </button>
              {renderBranch(varNode.id, depth + 1)}
              <span className="text-[#8E8B86]">)</span>
            </span>,
          );
        }
      }

      cursorId = mainId;
    }

    return elements;
  };

  const turnColor: PieceColor = new Chess(displayedFen).turn();

  return (
    <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-4 px-2 sm:px-5 py-3 pb-24 md:pb-4 min-h-full lg:h-screen lg:overflow-hidden">
      {/* Left/Center: EvalBar + Free Analysis Board */}
      <div className="flex items-stretch justify-center gap-2.5 w-full lg:w-auto">
        <div className="hidden sm:flex flex-col items-center py-10">
          <EvalBar
            cp={evalData?.cp ?? 15}
            mate={evalData?.mate}
            orientation={orientation}
            visible={settings.showEvalBar}
          />
        </div>

        <div className="flex flex-col justify-center w-full max-w-[min(94vw,640px)] lg:w-[min(56vw,calc(100vh-120px))] lg:max-w-[740px]">
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-[#262421] px-3.5 py-2 border border-[#3A3733]/70">
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="h-4 w-4 text-[#81B64C] shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                {opening.name}
              </span>
              <span className="rounded bg-[#3C3A37] px-1.5 py-0.5 text-[10px] font-bold text-[#BABABA]">
                {opening.eco}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#BABABA] shrink-0">
              <span>{turnColor === 'w' ? '♔ White' : '♚ Black'} to move</span>
              {material.advantage !== 0 && (
                <span className="rounded bg-[#3C3A37] px-1.5 py-0.5 text-white tabular-nums">
                  {material.advantage > 0 ? `+${material.advantage} W` : `+${-material.advantage} B`}
                </span>
              )}
            </div>
          </div>

          <ChessBoardPanel
            boardId="analysis-board"
            fen={displayedFen}
            orientation={orientation}
            boardTheme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            highlightLegalMoves={settings.highlightLegalMoves}
            animationSpeedMs={settings.animationSpeedMs}
            interactive={!previewStep}
            allowPremoves={false}
            lastMove={
              previewStep
                ? { from: previewStep.from, to: previewStep.to }
                : activeNode.from
                  ? { from: activeNode.from, to: activeNode.to }
                  : null
            }
            customArrows={boardArrows}
            onMove={handleBoardMove}
          />
        </div>
      </div>

      {/* Right Panel */}
      <div className="flex flex-col w-full max-w-[min(94vw,640px)] lg:w-[400px] xl:w-[430px] lg:h-[calc(100vh-24px)] rounded-xl bg-[#262421] border border-[#3A3733]/80 shadow-2xl overflow-hidden shrink-0">
        {/* Top 3 Tabs */}
        <div className="grid grid-cols-3 border-b border-[#3A3733]/80 bg-[#1F1D1A]">
          {[
            { id: 'analysis' as AnalysisTab, label: 'Analysis', icon: Microscope },
            { id: 'import' as AnalysisTab, label: 'Import / PGN', icon: Download },
            { id: 'coach' as AnalysisTab, label: 'Coach', icon: MessageSquare },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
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

        {/* Tab Body */}
        <div className="flex-1 min-h-[260px] overflow-hidden flex flex-col">
          {activeTab === 'analysis' && (
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {/* Top 3 Engine Lines (MultiPV 3) */}
              <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 border-b border-[#3A3733]/60">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-[#81B64C]" />
                    <span className="text-xs font-extrabold text-white">Stockfish 19 (3 Lines)</span>
                    {evalData && engineEnabled && (
                      <span className="text-[10px] font-semibold text-[#BABABA] tabular-nums">
                        d{evalData.depth}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEngineEnabled((v) => !v)}
                    className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                      engineEnabled
                        ? 'bg-[#81B64C] text-white'
                        : 'bg-[#3C3A37] text-[#BABABA]'
                    }`}
                  >
                    {engineEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                {engineEnabled ? (
                  <div className="divide-y divide-[#3A3733]/40">
                    {engineLoading && engineLinesFormatted.length === 0 ? (
                      <div className="flex items-center gap-2 p-3 text-xs text-[#BABABA]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#81B64C]" />
                        <span>Calculating top 3 variations...</span>
                      </div>
                    ) : (
                      engineLinesFormatted.map((line) => (
                        <div
                          key={line.multipv}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-[#2A2824]"
                        >
                          <span className="w-11 shrink-0 rounded bg-[#312E2B] py-0.5 text-center text-[11px] font-extrabold text-white tabular-nums">
                            {line.scoreLabel}
                          </span>
                          <div className="flex flex-wrap gap-1 min-w-0">
                            {line.steps.map((st, idx) => (
                              <button
                                key={`${st.uci}-${idx}`}
                                type="button"
                                onClick={() => idx === 0 && handlePlayEngineStep(st)}
                                className={`font-bold tabular-nums ${
                                  idx === 0
                                    ? 'text-[#A3D160] hover:underline cursor-pointer'
                                    : 'text-[#BABABA]'
                                }`}
                                title={idx === 0 ? `Play ${st.san} on board` : undefined}
                              >
                                {st.san}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="p-3 text-xs text-[#8E8B86]">Engine paused. Toggle ON to analyze.</div>
                )}
              </div>

              {/* Variation Move Tree */}
              <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#BABABA]">
                    Move Tree &amp; Variations
                  </span>
                  <span className="text-[10px] text-[#8E8B86]">
                    Step back &amp; play to branch
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1 min-h-[80px] content-start">
                  {tree.nodes[tree.rootId].children.length === 0 ? (
                    <span className="text-xs text-[#8E8B86]">
                      Make moves on the board or load a PGN to build a move tree.
                    </span>
                  ) : (
                    renderBranch(tree.rootId)
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'import' && (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* External API Importer (Lichess / Chess.com) */}
              <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-3 space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#A3D160]">
                  Import by Username (Free Public API)
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'lichess' as const, label: 'Lichess.org' },
                    { id: 'chesscom' as const, label: 'Chess.com' },
                  ].map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => setExternalSource(src.id)}
                      className={`rounded-lg py-1.5 text-xs font-bold cursor-pointer border ${
                        externalSource === src.id
                          ? 'bg-[#3C3A37] text-white border-[#81B64C]'
                          : 'bg-[#262421] text-[#BABABA] border-[#3A3733]/60'
                      }`}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleFetchExternal} className="flex gap-1.5">
                  <input
                    type="text"
                    value={externalUsername}
                    onChange={(e) => setExternalUsername(e.target.value)}
                    placeholder={`Enter ${externalSource === 'lichess' ? 'Lichess' : 'Chess.com'} username...`}
                    className="flex-1 rounded-lg bg-[#262421] border border-[#3A3733] px-3 py-1.5 text-xs text-white focus:border-[#81B64C] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={externalLoading}
                    className="cm-btn-green px-3 py-1.5 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    {externalLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    <span>Fetch</span>
                  </button>
                </form>

                {externalError && <p className="text-xs text-[#E57373]">{externalError}</p>}

                {externalGames.length > 0 && (
                  <div className="max-h-44 overflow-y-auto space-y-1.5 pt-1">
                    {externalGames.map((g) => (
                      <div
                        key={g.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#262421] p-2 border border-[#3A3733]/60"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-white truncate">
                            {g.whiteName} ({g.whiteRating}) vs {g.blackName} ({g.blackRating})
                          </div>
                          <div className="text-[10px] text-[#BABABA]">
                            {g.resultLabel} • {g.timeControl} {g.openingName ? `• ${g.openingName}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const parsed = importPgnToMoveTree(g.pgn);
                              if (parsed) {
                                setTree(parsed.tree);
                                setActiveNodeId(parsed.lastId);
                                setActiveTab('analysis');
                              }
                            }}
                            className="rounded bg-[#3C3A37] hover:bg-[#4F4C48] px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                          >
                            Analyze
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const saved = importedSummaryToSavedGame(g, externalUsername);
                              if (saved) {
                                saveGame(saved);
                                onOpenReviewForGame(saved.id);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded bg-[#81B64C] hover:bg-[#A3D160] px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Review
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* FEN Export & Import */}
              <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">FEN Position</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('fen')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#A3D160] cursor-pointer"
                  >
                    {copiedField === 'fen' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedField === 'fen' ? 'Copied!' : 'Copy FEN'}
                  </button>
                </div>
                <div className="rounded bg-[#262421] p-2 text-[10px] font-mono text-[#BABABA] break-all select-all">
                  {baseFen}
                </div>
                <form onSubmit={handleLoadFen} className="flex gap-1.5">
                  <input
                    type="text"
                    value={fenInput}
                    onChange={(e) => setFenInput(e.target.value)}
                    placeholder="Paste FEN to load..."
                    className="flex-1 rounded-lg bg-[#262421] border border-[#3A3733] px-2.5 py-1.5 text-xs text-white focus:border-[#81B64C] focus:outline-none"
                  />
                  <button type="submit" className="cm-btn-dark px-3 py-1.5 text-xs cursor-pointer">
                    Load FEN
                  </button>
                </form>
              </div>

              {/* PGN Export & Import */}
              <div className="rounded-xl bg-[#1F1D1A] border border-[#3A3733]/70 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">PGN Export / Import</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('pgn')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#A3D160] cursor-pointer"
                  >
                    {copiedField === 'pgn' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedField === 'pgn' ? 'Copied!' : 'Copy PGN'}
                  </button>
                </div>
                <form onSubmit={handleLoadPgn} className="space-y-2">
                  <textarea
                    rows={3}
                    value={pgnInput}
                    onChange={(e) => setPgnInput(e.target.value)}
                    placeholder="Paste PGN moves (e.g. 1. e4 e5 2. Nf3 Nc6)..."
                    className="w-full rounded-lg bg-[#262421] border border-[#3A3733] p-2 text-xs text-white focus:border-[#81B64C] focus:outline-none"
                  />
                  {importError && <p className="text-xs text-[#E57373]">{importError}</p>}
                  <button type="submit" className="cm-btn-dark w-full py-1.5 text-xs cursor-pointer">
                    Load PGN into Move Tree
                  </button>
                </form>
              </div>
            </div>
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
              onSendQuestion={handleAskAnalysisCoach}
              onPreviewLineStep={(step) => setPreviewStep(step)}
              activePreviewStep={previewStep}
            />
          )}
        </div>

        {/* Bottom Navigation Bar */}
        <div className="border-t border-[#3A3733]/80 bg-[#211F1C] p-2.5">
          <div className="grid grid-cols-6 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPreviewStep(null);
                setActiveNodeId(tree.rootId);
              }}
              disabled={activeNode.id === tree.rootId}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              title="Start position"
              aria-label="Start position"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewStep(null);
                if (activeNode.parentId) setActiveNodeId(activeNode.parentId);
              }}
              disabled={!activeNode.parentId}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              title="Previous move"
              aria-label="Previous move"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewStep(null);
                if (activeNode.children[0]) setActiveNodeId(activeNode.children[0]);
              }}
              disabled={activeNode.children.length === 0}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              title="Next move"
              aria-label="Next move"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewStep(null);
                setActiveNodeId(getMainlineLastId(tree, activeNode.id));
              }}
              disabled={activeNode.children.length === 0}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              title="End of line"
              aria-label="End of line"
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
            <button
              type="button"
              onClick={() => {
                setPreviewStep(null);
                setTree(createMoveTree());
                setActiveNodeId('root');
              }}
              className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
              title="Reset board"
              aria-label="Reset board"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
