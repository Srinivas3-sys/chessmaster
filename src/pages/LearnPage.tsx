import React, { useState, useMemo } from 'react';
import { Chess } from 'chess.js';
import type { Arrow } from 'react-chessboard';
import {
  GraduationCap,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  ArrowRight,
  Lightbulb,
  Clock,
  Award,
} from 'lucide-react';
import { LESSONS, type LessonItem } from '../data/lessons';
import type { UserSettings } from '../types/chess';
import {
  loadLessonProgress,
  markLessonChallengeDone,
  saveLastActivity,
  type LessonProgressMap,
} from '../services/storage';
import { soundEngine } from '../utils/sound';
import { ChessBoardPanel } from '../components/board/ChessBoardPanel';

interface LearnPageProps {
  settings: UserSettings;
}

export const LearnPage: React.FC<LearnPageProps> = ({ settings }) => {
  const [progressMap, setProgressMap] = useState<LessonProgressMap>(() => loadLessonProgress());
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);
  const [challengeIdx, setChallengeIdx] = useState<number>(0);
  const [boardFen, setBoardFen] = useState<string>('');
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [solvedCurrent, setSolvedCurrent] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [hintStep, setHintStep] = useState<0 | 1 | 2>(0);

  const openLesson = (lesson: LessonItem) => {
    const doneIds = progressMap[lesson.id] || [];
    const firstIncomplete = lesson.challenges.findIndex((c) => !doneIds.includes(c.id));
    const startIdx = firstIncomplete >= 0 ? firstIncomplete : 0;
    const ch = lesson.challenges[startIdx];

    setActiveLesson(lesson);
    setChallengeIdx(startIdx);
    setBoardFen(ch.fen);
    setLastMove(null);
    setSolvedCurrent(false);
    setFeedback(null);
    setHintStep(0);

    saveLastActivity({
      section: 'learn',
      title: `Lesson: ${lesson.title}`,
      subtitle: `${lesson.level} • ${lesson.category}`,
      timestamp: Date.now(),
    });
  };

  const loadChallenge = (lesson: LessonItem, idx: number) => {
    const ch = lesson.challenges[idx];
    setChallengeIdx(idx);
    setBoardFen(ch.fen);
    setLastMove(null);
    setSolvedCurrent(false);
    setFeedback(null);
    setHintStep(0);
  };

  const activeChallenge = activeLesson ? activeLesson.challenges[challengeIdx] : null;

  const hintHighlights = useMemo(() => {
    if (!activeChallenge || hintStep === 0) return {};
    const map: Record<string, string> = {};
    if (hintStep >= 1) {
      map[activeChallenge.expectedUci.slice(0, 2)] = 'rgba(247, 198, 49, 0.55)';
      for (const sq of activeChallenge.hintSquares || []) {
        map[sq] = 'rgba(129, 182, 76, 0.35)';
      }
    }
    return map;
  }, [activeChallenge, hintStep]);

  const hintArrows: Arrow[] = useMemo(() => {
    if (!activeChallenge || hintStep < 2) return [];
    return [
      {
        startSquare: activeChallenge.expectedUci.slice(0, 2),
        endSquare: activeChallenge.expectedUci.slice(2, 4),
        color: 'rgba(129, 182, 76, 0.94)',
      },
    ];
  }, [activeChallenge, hintStep]);

  const handleLessonMove = (
    from: string,
    to: string,
    promotion?: 'q' | 'n' | 'r' | 'b',
  ): boolean => {
    if (!activeLesson || !activeChallenge || solvedCurrent) return false;

    const chess = new Chess(boardFen);
    let mv;
    try {
      mv = chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!mv) return false;

    const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    if (uci !== activeChallenge.expectedUci) {
      soundEngine.playError();
      setFeedback({
        type: 'error',
        text: `${mv.san} isn't the target move — try again or click Hint!`,
      });
      return false;
    }

    soundEngine.playSuccess();
    setBoardFen(chess.fen());
    setLastMove({ from, to });
    setSolvedCurrent(true);
    setHintStep(0);
    setFeedback({ type: 'success', text: `Well done! ${mv.san} completes this challenge.` });
    const updated = markLessonChallengeDone(activeLesson.id, activeChallenge.id);
    setProgressMap(updated);
    return true;
  };

  // ---------- LESSON CARDS OVERVIEW ----------
  if (!activeLesson || !activeChallenge) {
    const beginnerLessons = LESSONS.filter((l) => l.level === 'Beginner');
    const intermediateLessons = LESSONS.filter((l) => l.level === 'Intermediate');

    const countCompleted = (items: LessonItem[]) => {
      let done = 0;
      let total = 0;
      for (const l of items) {
        total += l.challenges.length;
        done += (progressMap[l.id] || []).length;
      }
      return { done, total };
    };

    const begStats = countCompleted(beginnerLessons);
    const intStats = countCompleted(intermediateLessons);

    const renderGroup = (
      title: string,
      subtitle: string,
      items: LessonItem[],
      stats: { done: number; total: number },
    ) => {
      const pct = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
      return (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#262421] px-5 py-4 border border-[#3A3733]/70">
            <div>
              <h2 className="text-lg font-extrabold text-white">{title}</h2>
              <p className="text-xs text-[#BABABA]">{subtitle}</p>
            </div>
            <div className="w-full sm:w-56 space-y-1">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-[#A3D160]">{pct}% Complete</span>
                <span className="text-[#BABABA] tabular-nums">
                  {stats.done} / {stats.total} steps
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#181614] overflow-hidden">
                <div
                  className="h-full bg-[#81B64C] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {items.map((lesson) => {
              const doneCount = (progressMap[lesson.id] || []).length;
              const totalCount = lesson.challenges.length;
              const lessonPct = Math.round((doneCount / totalCount) * 100);
              const isFinished = doneCount >= totalCount;

              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => openLesson(lesson)}
                  className="group rounded-xl bg-[#262421] hover:bg-[#312E2B] border border-[#3A3733]/70 hover:border-[#81B64C]/70 p-4 text-left transition-all cursor-pointer flex flex-col justify-between gap-4 shadow-lg"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#3C3A37] text-2xl shadow-inner group-hover:scale-105 transition-transform">
                      {lesson.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#81B64C]">
                          {lesson.category}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#BABABA]">
                          <Clock className="h-3 w-3" /> {lesson.durationMin}m
                        </span>
                      </div>
                      <h3 className="mt-0.5 text-base font-extrabold text-white group-hover:text-[#A3D160] transition-colors">
                        {lesson.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#BABABA] leading-relaxed">
                        {lesson.description}
                      </p>
                    </div>
                  </div>

                  {/* Lesson Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      {isFinished ? (
                        <span className="inline-flex items-center gap-1 text-[#81B64C]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                        </span>
                      ) : (
                        <span className="text-[#BABABA]">
                          {doneCount} / {totalCount} Challenges
                        </span>
                      )}
                      <span className="text-white tabular-nums">{lessonPct}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#181614] overflow-hidden">
                      <div
                        className="h-full bg-[#81B64C] transition-all duration-300"
                        style={{ width: `${lessonPct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      );
    };

    return (
      <div className="mx-auto max-w-[1180px] px-4 py-6 sm:px-6 lg:px-8 pb-24 md:pb-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              Guided Chess Lessons
            </h1>
            <p className="mt-1 text-sm text-[#BABABA]">
              Interactive bite-sized courses grouped by skill level. Play every key idea directly on the board.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-[#262421] px-4 py-2 border border-[#3A3733]/70">
            <GraduationCap className="h-5 w-5 text-[#81B64C]" />
            <span className="text-sm font-bold text-white tabular-nums">
              {begStats.done + intStats.done} / {begStats.total + intStats.total} Challenges Done
            </span>
          </div>
        </div>

        {renderGroup(
          'Beginner Track',
          'Core opening rules, king safety, spotting free pieces, and essential checkmates',
          beginnerLessons,
          begStats,
        )}

        {renderGroup(
          'Intermediate Track',
          'Pins, forks, deflection sacrifices, skewers, and endgame conversion',
          intermediateLessons,
          intStats,
        )}
      </div>
    );
  }

  // ---------- INTERACTIVE LESSON RUNNER ----------
  const isLastChallenge = challengeIdx >= activeLesson.challenges.length - 1;

  return (
    <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-4 px-2 sm:px-5 py-3 pb-24 md:pb-4 min-h-full lg:h-screen lg:overflow-hidden">
      {/* Left Board */}
      <div className="flex flex-col justify-center w-full max-w-[min(94vw,640px)] lg:w-[min(56vw,calc(100vh-110px))] lg:max-w-[740px]">
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-[#262421] px-3.5 py-2 border border-[#3A3733]/70">
          <button
            type="button"
            onClick={() => setActiveLesson(null)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#BABABA] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>All Lessons</span>
          </button>
          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
            {activeLesson.icon} {activeLesson.title}
          </span>
          <span className="rounded bg-[#3C3A37] px-2 py-0.5 text-[11px] font-bold text-[#A3D160] tabular-nums">
            {challengeIdx + 1} / {activeLesson.challenges.length}
          </span>
        </div>

        <div className="relative">
          <ChessBoardPanel
            boardId={`lesson-${activeChallenge.id}`}
            fen={boardFen}
            orientation={activeChallenge.orientation}
            boardTheme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            highlightLegalMoves={settings.highlightLegalMoves}
            animationSpeedMs={settings.animationSpeedMs}
            interactive={!solvedCurrent}
            playerColor={activeChallenge.orientation}
            allowPremoves={false}
            lastMove={lastMove}
            customArrows={hintArrows}
            customSquareHighlights={hintHighlights}
            onMove={handleLessonMove}
          />

          {feedback && (
            <div
              className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold shadow-2xl cm-animate-in ${
                feedback.type === 'success'
                  ? 'bg-[#81B64C] text-white'
                  : 'bg-[#CA3431] text-white'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}
        </div>
      </div>

      {/* Right Lesson Panel */}
      <div className="flex flex-col justify-between w-full max-w-[min(94vw,640px)] lg:w-[390px] xl:w-[420px] lg:h-[calc(100vh-24px)] rounded-xl bg-[#262421] border border-[#3A3733]/80 shadow-2xl overflow-hidden shrink-0">
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex items-center justify-between">
            <span className="rounded-md bg-[#3C3A37] px-2.5 py-1 text-[11px] font-bold text-[#A3D160]">
              {activeLesson.level} • {activeLesson.category}
            </span>
            <span className="text-xs font-bold text-[#BABABA]">
              {activeChallenge.orientation === 'w' ? '♔ Play White' : '♚ Play Black'}
            </span>
          </div>

          {/* Progress Stepper */}
          <div className="grid grid-cols-3 gap-1.5">
            {activeLesson.challenges.map((ch, idx) => {
              const isDone = (progressMap[activeLesson.id] || []).includes(ch.id);
              const isCurr = idx === challengeIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => loadChallenge(activeLesson, idx)}
                  className={`h-2 rounded-full transition-colors cursor-pointer ${
                    isDone ? 'bg-[#81B64C]' : isCurr ? 'bg-[#F7C631]' : 'bg-[#3C3A37]'
                  }`}
                  title={`Challenge ${idx + 1}`}
                />
              );
            })}
          </div>

          {/* Coach Teaching Card */}
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3D7A8A] text-lg">
              🎓
            </div>
            <div className="flex-1 rounded-xl rounded-tl-sm bg-[#1F1D1A] border border-[#3A3733]/80 p-3.5 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#A3D160]">
                Challenge {challengeIdx + 1}
              </div>
              <p className="text-sm font-semibold leading-relaxed text-white">
                {activeChallenge.prompt}
              </p>
            </div>
          </div>

          {/* Explanation revealed after solving */}
          {solvedCurrent && (
            <div className="rounded-xl bg-[#81B64C]/15 border border-[#81B64C]/50 p-4 space-y-1.5 cm-animate-in">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#A3D160]">
                <Award className="h-4 w-4" />
                <span>Key Takeaway</span>
              </div>
              <p className="text-xs leading-relaxed text-white">{activeChallenge.explanation}</p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-[#3A3733]/80 bg-[#211F1C] p-3.5 space-y-2">
          <button
            type="button"
            onClick={() => setHintStep((s) => (s < 2 ? ((s + 1) as 1 | 2) : 2))}
            disabled={solvedCurrent || hintStep >= 2}
            className="cm-btn-dark w-full py-2.5 text-xs flex items-center justify-center gap-1.5 text-[#F5C451] cursor-pointer"
          >
            <Lightbulb className="h-4 w-4" />
            <span>{hintStep === 0 ? 'Show Hint Square' : 'Show Solution Arrow'}</span>
          </button>

          {solvedCurrent && (
            <button
              type="button"
              onClick={() => {
                if (!isLastChallenge) {
                  loadChallenge(activeLesson, challengeIdx + 1);
                } else {
                  setActiveLesson(null);
                }
              }}
              className="cm-btn-green w-full py-3 text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{isLastChallenge ? 'Finish Lesson' : 'Next Challenge'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
