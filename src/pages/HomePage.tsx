import React from 'react';
import {
  Bot,
  Puzzle,
  BookOpen,
  ShieldCheck,
  GraduationCap,
  Play,
  Sparkles,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { Chessboard } from 'react-chessboard';
import type { BoardThemeId, NavSection } from '../types/chess';
import { BOARD_THEMES } from '../data/boardThemes';
import type { LastActivity } from '../services/storage';

interface HomePageProps {
  boardTheme: BoardThemeId;
  onNavigate: (section: NavSection) => void;
  lastActivity: LastActivity | null;
  gamesPlayedCount: number;
}

const FEATURED_CARDS: {
  id: NavSection;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  primary?: boolean;
}[] = [
  {
    id: 'play',
    title: 'Play vs Computer',
    subtitle: 'Battle bots from 400 to 2500 Elo with live hints & AI coaching',
    icon: Bot,
    accentBg: 'bg-[#81B64C]',
    primary: true,
  },
  {
    id: 'puzzles',
    title: 'Solve Puzzles',
    subtitle: 'Sharpen tactics with rated puzzles, themes & Puzzle Rush',
    icon: Puzzle,
    accentBg: 'bg-[#D9822B]',
  },
  {
    id: 'openings',
    title: 'Learn Openings',
    subtitle: 'Master ECO lines, key plans, and deadly opening traps',
    icon: BookOpen,
    accentBg: 'bg-[#4E8AC7]',
  },
  {
    id: 'review',
    title: 'Review Games',
    subtitle: 'Instant move-by-move accuracy, blunders & coach explanations',
    icon: ShieldCheck,
    accentBg: 'bg-[#2EA89C]',
  },
  {
    id: 'learn',
    title: 'Lessons',
    subtitle: 'Guided Beginner & Intermediate interactive courses',
    icon: GraduationCap,
    accentBg: 'bg-[#9A63B8]',
  },
];

// Showcase tactical position on the Home board preview
const SHOWCASE_FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

export const HomePage: React.FC<HomePageProps> = ({
  boardTheme,
  onNavigate,
  lastActivity,
  gamesPlayedCount,
}) => {
  const theme = BOARD_THEMES[boardTheme];

  return (
    <div className="mx-auto w-full max-w-[1220px] px-4 py-6 sm:px-6 lg:px-8 pb-24 md:pb-8">
      {/* Header banner */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Play, Learn &amp; Master Chess — <span className="text-[#81B64C]">100% Free</span>
          </h1>
          <p className="mt-1 text-sm text-[#BABABA]">
            Powered by in-browser Stockfish 19 WASM and your personal AI Chess Coach. No paywalls, no sign-up.
          </p>
        </div>
        <button
          onClick={() => onNavigate('play')}
          className="cm-btn-green flex items-center gap-2.5 px-6 py-3 text-base cursor-pointer"
        >
          <Play className="h-5 w-5 fill-current" />
          <span>Play Now</span>
        </button>
      </div>

      {/* Main Chess.com-style Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Large Interactive Preview Board + Continue Card */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl bg-[#262421] p-3.5 sm:p-4 shadow-xl border border-[#3A3733]/60">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#3D7A8A] text-base">
                  🎓
                </div>
                <div>
                  <div className="text-sm font-bold text-white">Coach Maya (1200)</div>
                  <div className="text-[11px] text-[#BABABA]">Interactive Preview Board</div>
                </div>
              </div>
              <span className="rounded-md bg-[#3C3A37] px-2.5 py-1 text-xs font-semibold text-[#A3D160]">
                100% Free Engine
              </span>
            </div>

            <div
              onClick={() => onNavigate('play')}
              className="group relative mx-auto aspect-square w-full max-w-[490px] overflow-hidden rounded-md cursor-pointer ring-1 ring-black/40"
              title="Click to jump straight into a game"
            >
              <Chessboard
                options={{
                  id: 'home-preview-board',
                  position: SHOWCASE_FEN,
                  allowDragging: false,
                  showNotation: true,
                  lightSquareStyle: { backgroundColor: theme.lightSquare },
                  darkSquareStyle: { backgroundColor: theme.darkSquare },
                  lightSquareNotationStyle: { color: theme.lightCoordColor, fontWeight: 700, fontSize: '11px' },
                  darkSquareNotationStyle: { color: theme.darkCoordColor, fontWeight: 700, fontSize: '11px' },
                  squareStyles: {
                    d1: { backgroundColor: theme.lastMoveHighlight },
                    h5: { backgroundColor: theme.lastMoveHighlight },
                  },
                }}
              />
              <div className="pointer-events-none absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/65 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 p-5">
                <span className="cm-btn-green px-5 py-2.5 text-sm flex items-center gap-2">
                  <Play className="h-4 w-4 fill-current" />
                  Launch Live Game Board
                </span>
              </div>
            </div>
          </div>

          {/* Continue Where You Left Off Card */}
          <div className="rounded-xl bg-[#262421] p-4 border border-[#3A3733]/60 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#3C3A37] text-[#81B64C]">
                <Clock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold uppercase tracking-wider text-[#81B64C]">
                  Continue Where You Left Off
                </div>
                <div className="text-sm font-bold text-white truncate">
                  {lastActivity ? lastActivity.title : 'Match vs Coach Maya (1200)'}
                </div>
                <div className="text-xs text-[#BABABA] truncate">
                  {lastActivity
                    ? lastActivity.subtitle
                    : `${gamesPlayedCount} local ${gamesPlayedCount === 1 ? 'game' : 'games'} saved • Ready to play`}
                </div>
              </div>
            </div>
            <button
              onClick={() => onNavigate(lastActivity?.section || 'play')}
              className="cm-btn-dark shrink-0 px-4 py-2 text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <span>Resume</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Right Column: Action Cards + Daily Puzzle Widget */}
        <div className="lg:col-span-6 space-y-4">
          {/* Primary & Feature Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {FEATURED_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  onClick={() => onNavigate(card.id)}
                  className={`group flex items-start gap-3.5 rounded-xl p-4 text-left transition-all duration-150 cursor-pointer border ${
                    card.primary
                      ? 'sm:col-span-2 bg-[#262421] hover:bg-[#3C3A37] border-[#81B64C]/50 shadow-lg'
                      : 'bg-[#262421] hover:bg-[#3C3A37] border-[#3A3733]/60'
                  }`}
                >
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${card.accentBg} text-white shadow-md group-hover:scale-105 transition-transform`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-white">{card.title}</span>
                      <ArrowRight className="h-4 w-4 text-[#BABABA] group-hover:text-white group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#BABABA]">{card.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Daily Puzzle Widget */}
          <div className="rounded-xl bg-[#262421] p-4 border border-[#3A3733]/60 shadow-lg">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#F5C451]" />
                <h2 className="text-base font-bold text-white">Daily Tactical Puzzle</h2>
              </div>
              <span className="rounded bg-[#3C3A37] px-2 py-0.5 text-[11px] font-bold text-[#BABABA]">
                Rated 1180 • Fork
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div
                onClick={() => onNavigate('puzzles')}
                className="w-36 h-36 shrink-0 rounded-md overflow-hidden cursor-pointer ring-1 ring-black/40 hover:ring-[#81B64C] transition-all"
              >
                <Chessboard
                  options={{
                    id: 'daily-puzzle-mini',
                    position: 'r2qkb1r/ppp2ppp/2n1bn2/3pp3/4P3/1NN5/PPPP1PPP/R1BQKB1R w KQkq - 0 6',
                    allowDragging: false,
                    showNotation: false,
                    lightSquareStyle: { backgroundColor: theme.lightSquare },
                    darkSquareStyle: { backgroundColor: theme.darkSquare },
                  }}
                />
              </div>
              <div className="flex-1 text-center sm:text-left">
                <div className="text-sm font-bold text-white">White to move — Find the tactic!</div>
                <p className="mt-1 text-xs text-[#BABABA] leading-relaxed">
                  Spot the forcing sequence to win material. Train daily to boost pattern recognition and tactical vision.
                </p>
                <button
                  onClick={() => onNavigate('puzzles')}
                  className="cm-btn-green mt-3 inline-flex items-center gap-2 px-4 py-2 text-sm cursor-pointer"
                >
                  <Puzzle className="h-4 w-4" />
                  <span>Solve Daily Puzzle</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
