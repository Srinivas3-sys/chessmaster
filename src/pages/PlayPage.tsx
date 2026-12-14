import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Chess } from 'chess.js';
import type { Arrow } from 'react-chessboard';
import { Eye, EyeOff, MessageSquare, List, PlusCircle } from 'lucide-react';
import type {
  BotProfile,
  GameResult,
  NavSection,
  PieceColor,
  PlayedMove,
  SavedGame,
  TimeControl,
  UserSettings,
} from '../types/chess';
import { BOTS, TIME_CONTROLS } from '../data/bots';
import { detectOpeningFromSans } from '../data/openingNames';
import { stockfishService } from '../engine/stockfishWorker';
import type { ValidatedMoveStep } from '../engine/evaluation';
import {
  askCoachQuestion,
  evaluatePlayedMoveVerdict,
  getProgressiveCoachHint,
} from '../coach/coachService';
import { computeMaterialFromFen } from '../utils/chessHelpers';
import { soundEngine } from '../utils/sound';
import { saveGame, saveLastActivity } from '../services/storage';
import { ChessBoardPanel, type QueuedPremove } from '../components/board/ChessBoardPanel';
import { EvalBar } from '../components/board/EvalBar';
import { PlayerBar } from '../components/board/PlayerBar';
import { NewGameTab, type ColorChoice } from '../components/game/NewGameTab';
import { MovesTab } from '../components/game/MovesTab';
import { ActionBar } from '../components/game/ActionBar';
import { GameOverModal } from '../components/game/GameOverModal';
import { CoachChatPanel, type CoachChatMessage } from '../components/coach/CoachChatPanel';

type RightTab = 'new' | 'moves' | 'coach';

interface PlayPageProps {
  settings: UserSettings;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
  onNavigate: (section: NavSection) => void;
  onOpenReviewForGame: (gameId: string) => void;
}

const INITIAL_FEN = new Chess().fen();

const INITIAL_COACH_MESSAGE: CoachChatMessage = {
  id: 'welcome-coach',
  role: 'coach',
  title: 'Coach Ready',
  text: 'Play a move and I will evaluate it in real time, or ask me for a progressive hint, threat check, or plan anytime!',
  source: 'engine',
};

export const PlayPage: React.FC<PlayPageProps> = ({
  settings,
  onUpdateSettings,
  onNavigate,
  onOpenReviewForGame,
}) => {
  // Setup state
  const [selectedBot, setSelectedBot] = useState<BotProfile>(BOTS[2]); // Coach Maya (1200) default
  const [colorChoice, setColorChoice] = useState<ColorChoice>('w');
  const [selectedTimeControl, setSelectedTimeControl] = useState<TimeControl>(TIME_CONTROLS[5]); // 10 min

  // Live game state
  const [rightTab, setRightTab] = useState<RightTab>('moves');
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [moves, setMoves] = useState<PlayedMove[]>([]);
  const [viewPly, setViewPly] = useState<number>(0);
  const [isGameActive, setIsGameActive] = useState<boolean>(true);
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [showGameOverModal, setShowGameOverModal] = useState<boolean>(false);
  const [savedGameId, setSavedGameId] = useState<string | null>(null);

  // Clocks (in seconds)
  const [whiteClock, setWhiteClock] = useState<number>(selectedTimeControl.initialSeconds);
  const [blackClock, setBlackClock] = useState<number>(selectedTimeControl.initialSeconds);
  const activeTimeControlRef = useRef<TimeControl>(selectedTimeControl);

  // Engine & UI feedback
  const [evalCp, setEvalCp] = useState<number>(15);
  const [evalMate, setEvalMate] = useState<number | undefined>(undefined);
  const [isBotThinking, setIsBotThinking] = useState<boolean>(false);
  const [hintLoading, setHintLoading] = useState<boolean>(false);
  const [hintArrows, setHintArrows] = useState<Arrow[]>([]);
  const [hintSquareHighlights, setHintSquareHighlights] = useState<Record<string, string>>({});
  const [hintStep, setHintStep] = useState<0 | 1 | 2 | 3>(0);
  const [coachMessages, setCoachMessages] = useState<CoachChatMessage[]>([INITIAL_COACH_MESSAGE]);
  const [coachLoading, setCoachLoading] = useState<boolean>(false);
  const [previewStep, setPreviewStep] = useState<ValidatedMoveStep | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('Your move! Click or drag a piece.');
  const [premove, setPremove] = useState<QueuedPremove | null>(null);

  // Authoritative Chess instance ref for synchronous move logic
  const chessRef = useRef<Chess>(new Chess());
  const gameSessionIdRef = useRef<number>(1);
  const premoveRef = useRef<QueuedPremove | null>(null);
  premoveRef.current = premove;

  const hasClock = activeTimeControlRef.current.initialSeconds > 0;
  const currentTurn: PieceColor = chessRef.current.turn();

  // Compute displayed FEN & lastMove based on previewStep or viewPly
  const baseFen = useMemo(() => {
    if (viewPly === 0) return INITIAL_FEN;
    const target = moves[viewPly - 1];
    return target ? target.fenAfter : INITIAL_FEN;
  }, [moves, viewPly]);

  const displayedFen = previewStep ? previewStep.fenAfter : baseFen;

  const lastMove = useMemo(() => {
    if (previewStep) return { from: previewStep.from, to: previewStep.to };
    if (viewPly === 0) return null;
    const target = moves[viewPly - 1];
    return target ? { from: target.from, to: target.to } : null;
  }, [moves, viewPly, previewStep]);

  const activeBoardArrows = useMemo(() => {
    if (previewStep) {
      return [
        {
          startSquare: previewStep.from,
          endSquare: previewStep.to,
          color: 'rgba(129, 182, 76, 0.92)',
        },
      ];
    }
    return hintArrows;
  }, [previewStep, hintArrows]);

  const opening = useMemo(
    () => detectOpeningFromSans(moves.map((m) => m.san)),
    [moves],
  );

  const material = useMemo(() => computeMaterialFromFen(displayedFen), [displayedFen]);

  const concludeGame = useCallback(
    (result: GameResult, finalMoves: PlayedMove[], pColor: PieceColor, bot: BotProfile) => {
      setIsGameActive(false);
      setIsBotThinking(false);
      setPremove(null);
      setGameResult(result);
      setShowGameOverModal(true);
      setStatusMessage(`${result.label} — ${result.sublabel}`);
      soundEngine.playGameEnd();

      const openingInfo = detectOpeningFromSans(finalMoves.map((m) => m.san));
      const id = `game-${Date.now()}`;
      const record: SavedGame = {
        id,
        createdAt: Date.now(),
        playerColor: pColor,
        whiteName: pColor === 'w' ? settings.playerName : bot.name,
        whiteRating: pColor === 'w' ? settings.playerRating : bot.rating,
        blackName: pColor === 'b' ? settings.playerName : bot.name,
        blackRating: pColor === 'b' ? settings.playerRating : bot.rating,
        botId: bot.id,
        timeControlLabel: activeTimeControlRef.current.label,
        openingName: openingInfo.name,
        pgn: chessRef.current.pgn(),
        result,
        moves: finalMoves,
      };
      saveGame(record);
      setSavedGameId(id);
    },
    [settings.playerName, settings.playerRating],
  );

  const checkNaturalGameEnd = useCallback(
    (chess: Chess, updatedMoves: PlayedMove[], pColor: PieceColor, bot: BotProfile): boolean => {
      if (!chess.isGameOver()) return false;

      if (chess.isCheckmate()) {
        const winner: PieceColor = chess.turn() === 'w' ? 'b' : 'w';
        const playerWon = winner === pColor;
        concludeGame(
          {
            winner,
            reason: 'checkmate',
            label: playerWon ? 'You Won!' : `${bot.name} Won`,
            sublabel: 'by Checkmate',
          },
          updatedMoves,
          pColor,
          bot,
        );
      } else if (chess.isStalemate()) {
        concludeGame(
          {
            winner: 'draw',
            reason: 'stalemate',
            label: 'Game Drawn',
            sublabel: 'by Stalemate',
          },
          updatedMoves,
          pColor,
          bot,
        );
      } else if (chess.isThreefoldRepetition()) {
        concludeGame(
          {
            winner: 'draw',
            reason: 'repetition',
            label: 'Game Drawn',
            sublabel: 'by Threefold Repetition',
          },
          updatedMoves,
          pColor,
          bot,
        );
      } else if (chess.isInsufficientMaterial()) {
        concludeGame(
          {
            winner: 'draw',
            reason: 'insufficient_material',
            label: 'Game Drawn',
            sublabel: 'by Insufficient Material',
          },
          updatedMoves,
          pColor,
          bot,
        );
      } else {
        concludeGame(
          {
            winner: 'draw',
            reason: 'fifty_move',
            label: 'Game Drawn',
            sublabel: 'by 50-Move Rule',
          },
          updatedMoves,
          pColor,
          bot,
        );
      }
      return true;
    },
    [concludeGame],
  );

  // Evaluate current FEN for the EvalBar
  const refreshEvaluation = useCallback(async (fen: string, sessionId: number) => {
    try {
      const res = await stockfishService.evaluatePosition(fen, {
        depth: 10,
        moveTimeMs: 320,
        multiPV: 1,
      });
      if (gameSessionIdRef.current !== sessionId) return;
      setEvalCp(res.cp);
      setEvalMate(res.mate);
    } catch {
      // Non-blocking eval failure
    }
  }, []);

  const triggerBotMove = useCallback(
    async (
      sessionId: number,
      pColor: PieceColor,
      bot: BotProfile,
      currentMoves: PlayedMove[],
    ) => {
      const chess = chessRef.current;
      if (chess.isGameOver() || chess.turn() === pColor) return;

      setIsBotThinking(true);
      setStatusMessage(`${bot.name} is thinking...`);

      const startedAt = Date.now();
      const uci = await stockfishService.getBotMove(chess.fen(), bot);
      const elapsed = Date.now() - startedAt;
      if (elapsed < 260) {
        await new Promise((r) => setTimeout(r, 260 - elapsed));
      }

      if (gameSessionIdRef.current !== sessionId) return;
      if (chess.isGameOver() || chess.turn() === pColor) {
        setIsBotThinking(false);
        return;
      }

      const fenBefore = chess.fen();
      const moveObj = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? (uci[4] as 'q' | 'n' | 'r' | 'b') : undefined,
      });

      setIsBotThinking(false);

      if (!moveObj) return;

      // Apply clock increment to bot's color
      const inc = activeTimeControlRef.current.incrementSeconds;
      if (inc > 0 && activeTimeControlRef.current.initialSeconds > 0) {
        if (moveObj.color === 'w') setWhiteClock((t) => t + inc);
        else setBlackClock((t) => t + inc);
      }

      // Play appropriate sound
      if (chess.isCheck()) soundEngine.playCheck();
      else if (moveObj.flags.includes('k') || moveObj.flags.includes('q')) soundEngine.playCastle();
      else if (moveObj.promotion) soundEngine.playPromote();
      else if (moveObj.captured) soundEngine.playCapture();
      else soundEngine.playMove();

      const played: PlayedMove = {
        ply: currentMoves.length + 1,
        moveNumber: Math.ceil((currentMoves.length + 1) / 2),
        color: moveObj.color,
        san: moveObj.san,
        uci,
        from: moveObj.from,
        to: moveObj.to,
        fenBefore,
        fenAfter: chess.fen(),
        captured: moveObj.captured,
        promotion: moveObj.promotion,
        isCheck: chess.inCheck(),
        isCheckmate: chess.isCheckmate(),
      };

      const nextMoves = [...currentMoves, played];
      setMoves(nextMoves);
      setViewPly(nextMoves.length);
      setHintArrows([]);
      setHintSquareHighlights({});
      setHintStep(0);
      setPreviewStep(null);
      refreshEvaluation(played.fenAfter, sessionId);

      if (checkNaturalGameEnd(chess, nextMoves, pColor, bot)) return;

      setStatusMessage('Your move!');

      // Execute queued premove if legal
      const queued = premoveRef.current;
      if (queued) {
        setPremove(null);
        const preCheck = chess
          .moves({ square: queued.from as never, verbose: true })
          .find((m) => m.to === queued.to);
        if (preCheck) {
          setTimeout(() => {
            if (gameSessionIdRef.current !== sessionId) return;
            executePlayerMove(
              queued.from,
              queued.to,
              queued.promotion || (preCheck.promotion ? 'q' : undefined),
              nextMoves,
              pColor,
              bot,
              sessionId,
            );
          }, 80);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [checkNaturalGameEnd, refreshEvaluation],
  );

  const runPlayerMoveVerdict = useCallback(
    async (played: PlayedMove, sessionId: number) => {
      try {
        const verdict = await evaluatePlayedMoveVerdict({
          fenBefore: played.fenBefore,
          fenAfter: played.fenAfter,
          playedSan: played.san,
          playedUci: played.uci,
          playedFrom: played.from,
          playedTo: played.to,
          moverColor: played.color,
          level: settings.coachLevel,
        });
        if (gameSessionIdRef.current !== sessionId) return;

        setMoves((prev) =>
          prev.map((m) =>
            m.ply === played.ply ? { ...m, classification: verdict.classification } : m,
          ),
        );

        setCoachMessages((prev) => [
          ...prev,
          {
            id: `verdict-${played.ply}-${Date.now()}`,
            role: 'coach',
            title: `${played.moveNumber}. ${played.san} — ${verdict.verdictTitle}`,
            classification: verdict.classification,
            text: verdict.text,
            lines: verdict.lines,
            source: 'engine',
          },
        ]);
      } catch {
        // Non-blocking verdict
      }
    },
    [settings.coachLevel],
  );

  const executePlayerMove = useCallback(
    (
      from: string,
      to: string,
      promotion?: 'q' | 'n' | 'r' | 'b',
      overrideMoves?: PlayedMove[],
      overridePColor?: PieceColor,
      overrideBot?: BotProfile,
      overrideSessionId?: number,
    ): boolean => {
      const pColor = overridePColor ?? playerColor;
      const bot = overrideBot ?? selectedBot;
      const sessionId = overrideSessionId ?? gameSessionIdRef.current;
      const currentMoves = overrideMoves ?? moves;

      if (!isGameActive && !overrideMoves) return false;
      const chess = chessRef.current;
      if (chess.turn() !== pColor || chess.isGameOver()) return false;

      const fenBefore = chess.fen();
      let moveObj;
      try {
        moveObj = chess.move({ from, to, promotion });
      } catch {
        return false;
      }
      if (!moveObj) return false;

      // Apply clock increment to player's color
      const inc = activeTimeControlRef.current.incrementSeconds;
      if (inc > 0 && activeTimeControlRef.current.initialSeconds > 0) {
        if (moveObj.color === 'w') setWhiteClock((t) => t + inc);
        else setBlackClock((t) => t + inc);
      }

      if (chess.isCheck()) soundEngine.playCheck();
      else if (moveObj.flags.includes('k') || moveObj.flags.includes('q')) soundEngine.playCastle();
      else if (moveObj.promotion) soundEngine.playPromote();
      else if (moveObj.captured) soundEngine.playCapture();
      else soundEngine.playMove();

      const played: PlayedMove = {
        ply: currentMoves.length + 1,
        moveNumber: Math.ceil((currentMoves.length + 1) / 2),
        color: moveObj.color,
        san: moveObj.san,
        uci: `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`,
        from: moveObj.from,
        to: moveObj.to,
        fenBefore,
        fenAfter: chess.fen(),
        captured: moveObj.captured,
        promotion: moveObj.promotion,
        isCheck: chess.inCheck(),
        isCheckmate: chess.isCheckmate(),
      };

      const nextMoves = [...currentMoves, played];
      setMoves(nextMoves);
      setViewPly(nextMoves.length);
      setHintArrows([]);
      setHintSquareHighlights({});
      setHintStep(0);
      setPreviewStep(null);
      refreshEvaluation(played.fenAfter, sessionId);
      runPlayerMoveVerdict(played, sessionId);

      saveLastActivity({
        section: 'play',
        title: `vs ${bot.name} (${bot.rating})`,
        subtitle: `Move ${played.moveNumber} • ${detectOpeningFromSans(nextMoves.map((m) => m.san)).name}`,
        timestamp: Date.now(),
      });

      if (checkNaturalGameEnd(chess, nextMoves, pColor, bot)) return true;

      // Bot responds
      triggerBotMove(sessionId, pColor, bot, nextMoves);
      return true;
    },
    [
      playerColor,
      selectedBot,
      moves,
      isGameActive,
      refreshEvaluation,
      runPlayerMoveVerdict,
      checkNaturalGameEnd,
      triggerBotMove,
    ],
  );

  // Start a new game
  const startNewGame = useCallback(
    (botOverride?: BotProfile) => {
      const bot = botOverride ?? selectedBot;
      const newSessionId = gameSessionIdRef.current + 1;
      gameSessionIdRef.current = newSessionId;
      stockfishService.stopSearch();

      const chosenColor: PieceColor =
        colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;

      chessRef.current = new Chess();
      activeTimeControlRef.current = selectedTimeControl;

      setPlayerColor(chosenColor);
      setOrientation(chosenColor);
      setMoves([]);
      setViewPly(0);
      setIsGameActive(true);
      setGameResult(null);
      setShowGameOverModal(false);
      setSavedGameId(null);
      setHintArrows([]);
      setHintSquareHighlights({});
      setHintStep(0);
      setPreviewStep(null);
      setCoachMessages([INITIAL_COACH_MESSAGE]);
      setPremove(null);
      setEvalCp(15);
      setEvalMate(undefined);
      setWhiteClock(selectedTimeControl.initialSeconds);
      setBlackClock(selectedTimeControl.initialSeconds);
      setRightTab('moves');
      soundEngine.playGameStart();

      saveLastActivity({
        section: 'play',
        title: `vs ${bot.name} (${bot.rating})`,
        subtitle: `${selectedTimeControl.label} • Playing as ${chosenColor === 'w' ? 'White' : 'Black'}`,
        timestamp: Date.now(),
      });

      if (chosenColor === 'b') {
        triggerBotMove(newSessionId, chosenColor, bot, []);
      } else {
        setStatusMessage('Your move as White!');
      }
    },
    [selectedBot, colorChoice, selectedTimeControl, triggerBotMove],
  );

  // Live clock countdown interval
  useEffect(() => {
    if (!isGameActive || !hasClock || moves.length === 0) return;

    let lastTick = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const deltaSec = (now - lastTick) / 1000;
      lastTick = now;

      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setWhiteClock((prev) => {
          const next = Math.max(0, prev - deltaSec);
          if (next === 0 && prev > 0) {
            concludeGame(
              {
                winner: 'b',
                reason: 'timeout',
                label: playerColor === 'b' ? 'You Won!' : `${selectedBot.name} Won`,
                sublabel: 'on Time',
              },
              moves,
              playerColor,
              selectedBot,
            );
          }
          return next;
        });
      } else {
        setBlackClock((prev) => {
          const next = Math.max(0, prev - deltaSec);
          if (next === 0 && prev > 0) {
            concludeGame(
              {
                winner: 'w',
                reason: 'timeout',
                label: playerColor === 'w' ? 'You Won!' : `${selectedBot.name} Won`,
                sublabel: 'on Time',
              },
              moves,
              playerColor,
              selectedBot,
            );
          }
          return next;
        });
      }
    }, 100);

    return () => clearInterval(timer);
  }, [isGameActive, hasClock, moves, playerColor, selectedBot, concludeGame]);

  // Progressive Hint Handler (1: Idea, 2: Piece square, 3: Exact move + arrow)
  const handleHint = async () => {
    if (!isGameActive || viewPly !== moves.length || chessRef.current.turn() !== playerColor) {
      return;
    }
    const nextStep = (hintStep >= 3 ? 3 : hintStep + 1) as 1 | 2 | 3;
    setHintLoading(true);
    setCoachLoading(true);
    setRightTab('coach');
    try {
      const fen = chessRef.current.fen();
      const hint = await getProgressiveCoachHint({
        fen,
        step: nextStep,
        level: settings.coachLevel,
      });
      setHintStep(nextStep);
      if (hint.highlightSquare) {
        setHintSquareHighlights({ [hint.highlightSquare]: 'rgba(247, 198, 49, 0.55)' });
      }
      if (hint.arrow) {
        setHintArrows([
          {
            startSquare: hint.arrow.startSquare,
            endSquare: hint.arrow.endSquare,
            color: 'rgba(129, 182, 76, 0.92)',
          },
        ]);
      }
      setStatusMessage(hint.text);
      setCoachMessages((prev) => [
        ...prev,
        {
          id: `hint-${nextStep}-${Date.now()}`,
          role: 'coach',
          title: hint.title,
          text: hint.text,
          lines: hint.line ? [hint.line] : undefined,
          source: 'engine',
        },
      ]);
    } catch {
      setCoachMessages((prev) => [
        ...prev,
        {
          id: `hint-err-${Date.now()}`,
          role: 'coach',
          title: 'Hint',
          text: 'Could not calculate a hint right now. Try again in a moment.',
          source: 'engine',
        },
      ]);
    } finally {
      setHintLoading(false);
      setCoachLoading(false);
    }
  };

  const handleAskCoach = async (question: string) => {
    setCoachMessages((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, role: 'user', text: question },
    ]);
    setCoachLoading(true);
    setRightTab('coach');
    try {
      const reply = await askCoachQuestion({
        fen: baseFen,
        moveHistorySans: moves.slice(0, viewPly).map((m) => m.san),
        question,
        level: settings.coachLevel,
        provider: settings.coachProvider,
        ollamaUrl: settings.ollamaUrl,
        ollamaModel: settings.ollamaModel,
      });
      setCoachMessages((prev) => [
        ...prev,
        {
          id: `coach-${Date.now()}`,
          role: 'coach',
          title: 'Coach Maya',
          text: reply.text,
          lines: reply.lines,
          source: reply.source,
        },
      ]);
    } catch {
      setCoachMessages((prev) => [
        ...prev,
        {
          id: `coach-err-${Date.now()}`,
          role: 'coach',
          title: 'Coach Maya',
          text: 'Sorry, I hit an analysis snag on that position. Please try asking again.',
          source: 'engine',
        },
      ]);
    } finally {
      setCoachLoading(false);
    }
  };

  const handleTakeback = () => {
    if (!isGameActive || moves.length === 0 || isBotThinking) return;
    const pliesToPop = chessRef.current.turn() === playerColor && moves.length >= 2 ? 2 : 1;
    const remaining = moves.slice(0, moves.length - pliesToPop);

    const rebuilt = new Chess();
    for (const m of remaining) {
      rebuilt.move({
        from: m.from,
        to: m.to,
        promotion: m.promotion as 'q' | 'n' | 'r' | 'b' | undefined,
      });
    }
    chessRef.current = rebuilt;
    setMoves(remaining);
    setViewPly(remaining.length);
    setHintArrows([]);
    setHintSquareHighlights({});
    setHintStep(0);
    setPreviewStep(null);
    setPremove(null);
    setStatusMessage('Move taken back. Your turn!');
    refreshEvaluation(rebuilt.fen(), gameSessionIdRef.current);
  };

  const handleResign = () => {
    if (!isGameActive) return;
    const winner: PieceColor = playerColor === 'w' ? 'b' : 'w';
    concludeGame(
      {
        winner,
        reason: 'resignation',
        label: `${selectedBot.name} Won`,
        sublabel: 'by Resignation',
      },
      moves,
      playerColor,
      selectedBot,
    );
  };

  const handleOfferDraw = () => {
    if (!isGameActive) return;
    if (moves.length < 16) {
      setStatusMessage(`${selectedBot.name} declined draw (too early in the game).`);
      return;
    }
    // Bot accepts if eval is roughly equal or favorable for player
    const botAdvantageCp = playerColor === 'w' ? -evalCp : evalCp;
    if (botAdvantageCp <= 40) {
      concludeGame(
        {
          winner: 'draw',
          reason: 'draw_agreement',
          label: 'Game Drawn',
          sublabel: 'by Agreement',
        },
        moves,
        playerColor,
        selectedBot,
      );
    } else {
      setStatusMessage(`${selectedBot.name} declined your draw offer.`);
    }
  };

  // Player bars order based on board orientation
  const topIsBlack = orientation === 'w';
  const topIsBot = topIsBlack ? playerColor === 'w' : playerColor === 'b';

  const renderBar = (isTop: boolean) => {
    const sideColor: PieceColor = isTop
      ? orientation === 'w'
        ? 'b'
        : 'w'
      : orientation;
    const isBotSide = sideColor !== playerColor;
    const captured = sideColor === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = sideColor === 'w' ? material.advantage : -material.advantage;
    const clock = sideColor === 'w' ? whiteClock : blackClock;
    const isActiveTurn = isGameActive && currentTurn === sideColor;

    if (isBotSide) {
      return (
        <PlayerBar
          name={selectedBot.name}
          title={selectedBot.title}
          rating={selectedBot.rating}
          flag={selectedBot.flag}
          avatarEmoji={selectedBot.avatarEmoji}
          avatarBg={selectedBot.avatarBg}
          capturedPieces={captured}
          materialAdvantage={adv}
          clockSeconds={clock}
          hasClock={hasClock}
          isActiveTurn={isActiveTurn}
          isThinking={isBotThinking && isGameActive}
        />
      );
    }
    return (
      <PlayerBar
        name={settings.playerName}
        rating={settings.playerRating}
        avatarEmoji="👤"
        avatarBg="#4E7827"
        capturedPieces={captured}
        materialAdvantage={adv}
        clockSeconds={clock}
        hasClock={hasClock}
        isActiveTurn={isActiveTurn}
      />
    );
  };

  const canInteractWithBoard =
    isGameActive && viewPly === moves.length && !previewStep;

  return (
    <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-4 px-2 sm:px-5 py-3 pb-24 md:pb-4 min-h-full lg:h-screen lg:overflow-hidden">
      {/* Left/Center Column: EvalBar + Top Bar + Square Board + Bottom Bar */}
      <div className="flex items-stretch justify-center gap-2.5 w-full lg:w-auto">
        {/* Vertical Eval Bar (toggleable) */}
        <div className="hidden sm:flex flex-col items-center py-12">
          <EvalBar
            cp={evalCp}
            mate={evalMate}
            orientation={orientation}
            visible={settings.showEvalBar}
          />
        </div>

        {/* Board Stack */}
        <div className="flex flex-col justify-center w-full max-w-[min(94vw,640px)] lg:w-[min(56vw,calc(100vh-146px))] lg:max-w-[740px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0">{renderBar(true)}</div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ showEvalBar: !settings.showEvalBar })}
              className="hidden sm:inline-flex items-center gap-1 rounded-md bg-[#262421] hover:bg-[#3C3A37] px-2 py-1 text-[11px] font-semibold text-[#BABABA] border border-[#3A3733]/60 cursor-pointer shrink-0"
              title={settings.showEvalBar ? 'Hide evaluation bar' : 'Show evaluation bar'}
            >
              {settings.showEvalBar ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>Eval</span>
            </button>
          </div>

          <ChessBoardPanel
            boardId="play-main-board"
            fen={displayedFen}
            orientation={orientation}
            boardTheme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            highlightLegalMoves={settings.highlightLegalMoves}
            animationSpeedMs={settings.animationSpeedMs}
            interactive={canInteractWithBoard}
            playerColor={playerColor}
            allowPremoves={settings.enablePremoves}
            lastMove={lastMove}
            customArrows={activeBoardArrows}
            customSquareHighlights={hintSquareHighlights}
            premove={premove}
            onSetPremove={setPremove}
            onMove={(from, to, promo) => executePlayerMove(from, to, promo)}
          />

          {renderBar(false)}
          {topIsBot ? null : null}
        </div>
      </div>

      {/* Right Panel: Tabbed Control Panel */}
      <div className="flex flex-col w-full max-w-[min(94vw,640px)] lg:w-[370px] xl:w-[400px] lg:h-[calc(100vh-24px)] rounded-xl bg-[#262421] border border-[#3A3733]/80 shadow-2xl overflow-hidden shrink-0">
        {/* Top 3 Tabs */}
        <div className="grid grid-cols-3 border-b border-[#3A3733]/80 bg-[#1F1D1A]">
          {[
            { id: 'new' as RightTab, label: 'New Game', icon: PlusCircle },
            { id: 'moves' as RightTab, label: 'Moves', icon: List },
            { id: 'coach' as RightTab, label: 'Coach', icon: MessageSquare },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = rightTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRightTab(tab.id)}
                className={`relative flex items-center justify-center gap-1.5 py-2.5 lg:py-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  active ? 'text-white bg-[#262421]' : 'text-[#BABABA] hover:text-white hover:bg-[#2C2A26]'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#81B64C]' : ''}`} />
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#81B64C]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div
          className={`flex-1 min-h-[160px] ${
            rightTab === 'coach' ? 'max-h-[360px]' : 'max-h-[260px]'
          } lg:max-h-none overflow-hidden flex flex-col`}
        >
          {rightTab === 'new' && (
            <NewGameTab
              selectedBot={selectedBot}
              onSelectBot={setSelectedBot}
              colorChoice={colorChoice}
              onSelectColor={setColorChoice}
              selectedTimeControl={selectedTimeControl}
              onSelectTimeControl={setSelectedTimeControl}
              onStartGame={() => startNewGame()}
              isGameActive={isGameActive}
            />
          )}

          {rightTab === 'moves' && (
            <MovesTab
              moves={moves}
              currentPly={viewPly}
              onSelectPly={(ply) => {
                setPreviewStep(null);
                setViewPly(ply);
              }}
              openingEco={opening.eco}
              openingName={opening.name}
              statusMessage={
                viewPly < moves.length
                  ? `Viewing move ${viewPly} of ${moves.length} (click >| to return to live game)`
                  : statusMessage
              }
            />
          )}

          {rightTab === 'coach' && (
            <CoachChatPanel
              messages={coachMessages}
              loading={coachLoading}
              hintStep={hintStep}
              canHint={isGameActive && viewPly === moves.length && currentTurn === playerColor}
              coachLevel={settings.coachLevel}
              coachProvider={settings.coachProvider}
              onChangeLevel={(coachLevel) => onUpdateSettings({ coachLevel })}
              onRequestHint={handleHint}
              onSendQuestion={handleAskCoach}
              onPreviewLineStep={(step) => setPreviewStep(step)}
              activePreviewStep={previewStep}
            />
          )}
        </div>

        {/* Game Over inline banner if user closed modal */}
        {!isGameActive && gameResult && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#1F1D1A] border-t border-[#3A3733]">
            <span className="text-xs font-bold text-[#A3D160] truncate">
              {gameResult.label} ({gameResult.sublabel})
            </span>
            <button
              type="button"
              onClick={() => setShowGameOverModal(true)}
              className="text-xs font-bold text-white underline hover:text-[#A3D160] cursor-pointer shrink-0"
            >
              Summary
            </button>
          </div>
        )}

        {/* Bottom Action Bar */}
        <ActionBar
          canGoBack={viewPly > 0}
          canGoForward={viewPly < moves.length}
          onFirst={() => setViewPly(0)}
          onPrev={() => setViewPly((p) => Math.max(0, p - 1))}
          onNext={() => setViewPly((p) => Math.min(moves.length, p + 1))}
          onLast={() => setViewPly(moves.length)}
          onFlip={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
          onHint={handleHint}
          onTakeback={handleTakeback}
          onResign={handleResign}
          onOfferDraw={handleOfferDraw}
          onOpenSettings={() => onNavigate('settings')}
          isGameActive={isGameActive}
          canTakeback={moves.length > 0 && !isBotThinking}
          hintLoading={hintLoading}
        />
      </div>

      {/* Game Over Modal */}
      {showGameOverModal && gameResult && (
        <GameOverModal
          result={gameResult}
          playerName={settings.playerName}
          playerRating={settings.playerRating}
          playerColor={playerColor}
          bot={selectedBot}
          onGameReview={() => {
            setShowGameOverModal(false);
            if (savedGameId) onOpenReviewForGame(savedGameId);
            else onNavigate('review');
          }}
          onRematch={() => startNewGame()}
          onNewGame={() => {
            setShowGameOverModal(false);
            setRightTab('new');
          }}
          onClose={() => setShowGameOverModal(false)}
        />
      )}
    </div>
  );
};
