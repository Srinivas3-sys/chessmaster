import React, { useMemo } from 'react';
import {
  TrendingUp,
  Target,
  Puzzle,
  BookOpen,
  AlertTriangle,
  GraduationCap,
  Flame,
  Trophy,
  ArrowRight,
} from 'lucide-react';
import openingsData from '../data/openings.json';
import { LESSONS } from '../data/lessons';
import type { NavSection, UserSettings } from '../types/chess';
import {
  loadLessonProgress,
  loadOpeningSrs,
  loadPuzzleStats,
  loadSavedGames,
} from '../services/storage';

interface ProgressPageProps {
  settings: UserSettings;
  onNavigate: (section: NavSection) => void;
}

const THEME_NAMES: Record<string, string> = {
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  backRankMate: 'Back Rank Mate',
  fork: 'Forks',
  pin: 'Pins',
  skewer: 'Skewers',
  sacrifice: 'Sacrifices',
  deflection: 'Deflection',
  attackingF2F7: 'Attacking f2/f7',
  endgame: 'Endgames',
  capture: 'Free Material',
  opening: 'Opening Tactics',
  advantage: 'Converting Advantage',
  kingSafety: 'King Safety',
};

export const ProgressPage: React.FC<ProgressPageProps> = ({ settings, onNavigate }) => {
  const games = useMemo(() => loadSavedGames(), []);
  const puzzleStats = useMemo(() => loadPuzzleStats(), []);
  const openingSrs = useMemo(() => loadOpeningSrs(), []);
  const lessonProgress = useMemo(() => loadLessonProgress(), []);

  // Compute accuracy trend from reviewed games
  const reviewedGames = useMemo(
    () =>
      games
        .filter((g) => g.whiteAccuracy !== undefined && g.blackAccuracy !== undefined)
        .slice(0, 12)
        .reverse(),
    [games],
  );

  const avgAccuracy = useMemo(() => {
    if (reviewedGames.length === 0) return null;
    const sum = reviewedGames.reduce((acc, g) => {
      const playerAcc = g.playerColor === 'w' ? g.whiteAccuracy! : g.blackAccuracy!;
      return acc + playerAcc;
    }, 0);
    return Math.round((sum / reviewedGames.length) * 10) / 10;
  }, [reviewedGames]);

  // Build rating history points (Rapid & Puzzle)
  const ratingSeries = useMemo(() => {
    const baseRapid = settings.playerRating;
    const rapidPoints: number[] = [];
    let cur = Math.max(400, baseRapid - games.length * 8);
    for (let i = games.length - 1; i >= 0; i--) {
      const g = games[i];
      if (g.result.winner === g.playerColor) cur += 12;
      else if (g.result.winner === 'draw') cur += 2;
      else cur = Math.max(350, cur - 9);
      rapidPoints.push(cur);
    }
    if (rapidPoints.length === 0) {
      rapidPoints.push(baseRapid - 25, baseRapid - 12, baseRapid);
    }
    return rapidPoints.slice(-10);
  }, [games, settings.playerRating]);

  const puzzleWinRate =
    puzzleStats.attemptedCount > 0
      ? Math.round((puzzleStats.solvedCount / puzzleStats.attemptedCount) * 100)
      : 0;

  const totalOpenings = openingsData.length;
  const masteredOpenings = openingsData.filter((op) => openingSrs[op.id]?.mastered);
  const practicedOpenings = openingsData.filter((op) => Boolean(openingSrs[op.id]));

  const totalChallenges = LESSONS.reduce((s, l) => s + l.challenges.length, 0);
  const completedChallenges = LESSONS.reduce(
    (s, l) => s + (lessonProgress[l.id]?.length || 0),
    0,
  );

  // Weak areas analysis (from puzzle themes + game mistakes/blunders)
  const weakAreas = useMemo(() => {
    const list: { label: string; detail: string; actionSection: NavSection; cta: string }[] = [];

    const themeEntries = Object.entries(puzzleStats.themeStats)
      .map(([theme, st]) => {
        const total = st.solved + st.failed;
        const rate = total > 0 ? Math.round((st.solved / total) * 100) : 100;
        return { theme, total, failed: st.failed, rate };
      })
      .filter((t) => t.failed > 0)
      .sort((a, b) => a.rate - b.rate);

    for (const t of themeEntries.slice(0, 2)) {
      list.push({
        label: THEME_NAMES[t.theme] || t.theme,
        detail: `${t.rate}% success rate (${t.failed} miss${t.failed === 1 ? '' : 'es'})`,
        actionSection: 'puzzles',
        cta: 'Drill Puzzles',
      });
    }

    let totalMistakes = 0;
    let totalBlunders = 0;
    for (const g of games) {
      for (const m of g.moves) {
        if (m.color === g.playerColor) {
          if (m.classification === 'mistake') totalMistakes++;
          if (m.classification === 'blunder') totalBlunders++;
        }
      }
    }

    if (totalBlunders > 0 || totalMistakes > 0) {
      list.push({
        label: 'Tactical Blunder Prevention',
        detail: `${totalBlunders} blunder(s) and ${totalMistakes} mistake(s) spotted in Game Review`,
        actionSection: 'review',
        cta: 'Review Mistakes',
      });
    }

    if (masteredOpenings.length === 0) {
      list.push({
        label: 'Opening Repertoire Recall',
        detail: 'No openings mastered in Spaced Repetition yet',
        actionSection: 'openings',
        cta: 'Practice Openings',
      });
    }

    if (list.length === 0) {
      list.push({
        label: 'Keep Building Momentum',
        detail: 'Play rated games, drill puzzles, or review a game to uncover tailored focus areas.',
        actionSection: 'puzzles',
        cta: 'Solve Puzzles',
      });
    }

    return list;
  }, [puzzleStats.themeStats, games, masteredOpenings.length]);

  // SVG Rating Chart geometry
  const chartW = 360;
  const chartH = 110;
  const minR = Math.min(...ratingSeries) - 30;
  const maxR = Math.max(...ratingSeries) + 30;
  const ratingCoords = ratingSeries.map((val, idx) => {
    const x =
      ratingSeries.length === 1 ? chartW / 2 : (idx / (ratingSeries.length - 1)) * (chartW - 24) + 12;
    const y = chartH - 14 - ((val - minR) / Math.max(1, maxR - minR)) * (chartH - 28);
    return { x, y, val };
  });
  const ratingPath = ratingCoords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const ratingArea = `${ratingPath} L${ratingCoords[ratingCoords.length - 1].x.toFixed(1)},${chartH} L${ratingCoords[0].x.toFixed(1)},${chartH} Z`;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 pb-24 md:pb-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">My Progress</h1>
          <p className="mt-1 text-sm text-[#BABABA]">
            Track your rating growth, game accuracy, puzzle mastery, openings, and recommended training areas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('play')}
          className="cm-btn-green px-5 py-2.5 text-sm flex items-center gap-2 cursor-pointer"
        >
          <span>Play a Game</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-[#262421] p-4 border border-[#3A3733]/70">
          <div className="flex items-center justify-between text-xs font-bold text-[#BABABA]">
            <span>Rapid Rating</span>
            <TrendingUp className="h-4 w-4 text-[#81B64C]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
            {ratingSeries[ratingSeries.length - 1]}
          </div>
          <div className="mt-1 text-[11px] text-[#BABABA]">{games.length} saved games</div>
        </div>

        <div className="rounded-xl bg-[#262421] p-4 border border-[#3A3733]/70">
          <div className="flex items-center justify-between text-xs font-bold text-[#BABABA]">
            <span>Puzzle Rating</span>
            <Puzzle className="h-4 w-4 text-[#D9822B]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
            {puzzleStats.rating}
          </div>
          <div className="mt-1 text-[11px] text-[#BABABA]">
            {puzzleStats.solvedCount} solved • Best streak {puzzleStats.bestStreak}
          </div>
        </div>

        <div className="rounded-xl bg-[#262421] p-4 border border-[#3A3733]/70">
          <div className="flex items-center justify-between text-xs font-bold text-[#BABABA]">
            <span>Avg. Accuracy</span>
            <Target className="h-4 w-4 text-[#2EA89C]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
            {avgAccuracy !== null ? `${avgAccuracy.toFixed(1)}%` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-[#BABABA]">
            {reviewedGames.length} reviewed game{reviewedGames.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-xl bg-[#262421] p-4 border border-[#3A3733]/70">
          <div className="flex items-center justify-between text-xs font-bold text-[#BABABA]">
            <span>Openings Mastered</span>
            <BookOpen className="h-4 w-4 text-[#4E8AC7]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white tabular-nums">
            {masteredOpenings.length} / {totalOpenings}
          </div>
          <div className="mt-1 text-[11px] text-[#BABABA]">
            {practicedOpenings.length} practiced • {completedChallenges}/{totalChallenges} lesson steps
          </div>
        </div>
      </div>

      {/* Charts Row: Rating Graph + Accuracy Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Rating Graph */}
        <section className="rounded-xl bg-[#262421] p-5 border border-[#3A3733]/70 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-white">Rating Progression</h2>
            <span className="text-xs font-semibold text-[#A3D160]">
              Current: {ratingSeries[ratingSeries.length - 1]}
            </span>
          </div>
          <div className="rounded-lg bg-[#1A1816] border border-[#3A3733]/60 p-2">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-32">
              <defs>
                <linearGradient id="ratingFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#81B64C" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#81B64C" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <line x1="0" y1={chartH / 2} x2={chartW} y2={chartH / 2} stroke="#3A3733" strokeDasharray="3 3" />
              <path d={ratingArea} fill="url(#ratingFill)" />
              <path d={ratingPath} fill="none" stroke="#81B64C" strokeWidth="2.5" strokeLinecap="round" />
              {ratingCoords.map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.8"
                  fill="#A3D160"
                  stroke="#1A1816"
                  strokeWidth="1.5"
                />
              ))}
            </svg>
          </div>
        </section>

        {/* Accuracy Trend */}
        <section className="rounded-xl bg-[#262421] p-5 border border-[#3A3733]/70 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-white">Game Accuracy Trend</h2>
            <span className="text-xs font-semibold text-[#BABABA]">
              {reviewedGames.length > 0 ? `Avg ${avgAccuracy?.toFixed(1)}%` : 'Run Game Review to track'}
            </span>
          </div>

          {reviewedGames.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-36 rounded-lg bg-[#1A1816] border border-[#3A3733]/60 text-center px-4">
              <p className="text-xs text-[#BABABA]">
                No reviewed games yet. Run Game Review on any game to plot your accuracy trend.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('review')}
                className="cm-btn-dark mt-3 px-4 py-1.5 text-xs cursor-pointer"
              >
                Open Game Review
              </button>
            </div>
          ) : (
            <div className="flex items-end gap-2 h-36 rounded-lg bg-[#1A1816] border border-[#3A3733]/60 p-3">
              {reviewedGames.map((g) => {
                const acc = g.playerColor === 'w' ? g.whiteAccuracy! : g.blackAccuracy!;
                return (
                  <div
                    key={g.id}
                    className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                    title={`${g.whiteName} vs ${g.blackName}: ${acc.toFixed(1)}%`}
                  >
                    <span className="text-[10px] font-bold text-[#BABABA] tabular-nums">
                      {Math.round(acc)}%
                    </span>
                    <div
                      className="w-full max-w-[34px] rounded-t bg-[#81B64C] transition-all"
                      style={{ height: `${Math.max(12, acc * 0.78)}%` }}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom 3-Card Grid: Puzzle Stats | Openings & Lessons | Weak Areas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Puzzle Stats */}
        <section className="rounded-xl bg-[#262421] p-5 border border-[#3A3733]/70 space-y-3">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#E6912C]" />
            <span>Puzzle Stats</span>
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-[#3A3733]/50">
              <span className="text-[#BABABA]">Puzzles Solved</span>
              <span className="font-bold text-white tabular-nums">{puzzleStats.solvedCount}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#3A3733]/50">
              <span className="text-[#BABABA]">Solve Accuracy</span>
              <span className="font-bold text-[#A3D160] tabular-nums">{puzzleWinRate}%</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#3A3733]/50">
              <span className="text-[#BABABA]">Best Streak</span>
              <span className="font-bold text-white tabular-nums">{puzzleStats.bestStreak}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#BABABA]">Puzzle Rush High Score</span>
              <span className="font-bold text-[#F5C451] tabular-nums flex items-center gap-1">
                <Trophy className="h-3.5 w-3.5" /> {puzzleStats.rushBestScore}
              </span>
            </div>
          </div>
        </section>

        {/* Openings & Lessons Mastery */}
        <section className="rounded-xl bg-[#262421] p-5 border border-[#3A3733]/70 space-y-3">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-[#81B64C]" />
            <span>Openings &amp; Lessons</span>
          </h2>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span className="text-[#BABABA]">Guided Lessons</span>
                <span className="text-white tabular-nums">
                  {completedChallenges} / {totalChallenges}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#181614] overflow-hidden">
                <div
                  className="h-full bg-[#81B64C]"
                  style={{
                    width: `${totalChallenges > 0 ? Math.round((completedChallenges / totalChallenges) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span className="text-[#BABABA]">Openings Mastered</span>
                <span className="text-white tabular-nums">
                  {masteredOpenings.length} / {totalOpenings}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#181614] overflow-hidden">
                <div
                  className="h-full bg-[#4E8AC7]"
                  style={{
                    width: `${Math.round((masteredOpenings.length / totalOpenings) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {masteredOpenings.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {masteredOpenings.slice(0, 4).map((op) => (
                  <span
                    key={op.id}
                    className="rounded bg-[#1F1D1A] px-2 py-0.5 text-[11px] font-bold text-[#A3D160] border border-[#81B64C]/40"
                  >
                    {op.eco} {op.name.split(':')[0]}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Weak Areas */}
        <section className="rounded-xl bg-[#262421] p-5 border border-[#3A3733]/70 space-y-3">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#F7C631]" />
            <span>Recommended Focus Areas</span>
          </h2>

          <div className="space-y-2.5">
            {weakAreas.map((area, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-lg bg-[#1F1D1A] p-3 border border-[#3A3733]/60"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{area.label}</div>
                  <div className="text-[11px] text-[#BABABA] truncate">{area.detail}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(area.actionSection)}
                  className="cm-btn-dark shrink-0 px-2.5 py-1.5 text-[11px] text-[#A3D160] cursor-pointer"
                >
                  {area.cta}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
