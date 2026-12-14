import type { NavSection, SavedGame, UserSettings } from '../types/chess';

const SETTINGS_KEY = 'chessmentor_settings_v1';
const GAMES_KEY = 'chessmentor_games_v1';
const LAST_ACTIVITY_KEY = 'chessmentor_last_activity_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  boardTheme: 'green',
  soundEnabled: true,
  showEvalBar: true,
  showCoordinates: true,
  highlightLegalMoves: true,
  enablePremoves: true,
  animationSpeedMs: 160,
  coachLevel: 'beginner',
  coachProvider: 'gemini',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'llama3.2',
  playerName: 'You',
  playerRating: 1000,
};

export interface LastActivity {
  section: NavSection;
  title: string;
  subtitle: string;
  timestamp: number;
}

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedGames(): SavedGame[] {
  try {
    const raw = localStorage.getItem(GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGame(game: SavedGame): void {
  try {
    const existing = loadSavedGames().filter((g) => g.id !== game.id);
    const updated = [game, ...existing].slice(0, 100);
    localStorage.setItem(GAMES_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLastActivity(): LastActivity | null {
  try {
    const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveLastActivity(activity: LastActivity): void {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, JSON.stringify(activity));
  } catch {
    // Ignore
  }
}

export interface PuzzleStats {
  rating: number;
  streak: number;
  bestStreak: number;
  solvedCount: number;
  attemptedCount: number;
  rushBestScore: number;
  solvedIds: string[];
  themeStats: Record<string, { solved: number; failed: number }>;
}

const PUZZLE_STATS_KEY = 'chessmentor_puzzle_stats_v1';

export const DEFAULT_PUZZLE_STATS: PuzzleStats = {
  rating: 900,
  streak: 0,
  bestStreak: 0,
  solvedCount: 0,
  attemptedCount: 0,
  rushBestScore: 0,
  solvedIds: [],
  themeStats: {},
};

export function loadPuzzleStats(): PuzzleStats {
  try {
    const raw = localStorage.getItem(PUZZLE_STATS_KEY);
    if (!raw) return DEFAULT_PUZZLE_STATS;
    return { ...DEFAULT_PUZZLE_STATS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PUZZLE_STATS;
  }
}

export function savePuzzleStats(stats: PuzzleStats): void {
  try {
    localStorage.setItem(PUZZLE_STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export interface OpeningSrsRecord {
  openingId: string;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextDueAt: number;
  lastPracticedAt: number;
  mistakesTotal: number;
  mastered: boolean;
}

const OPENING_SRS_KEY = 'chessmentor_opening_srs_v1';

export function loadOpeningSrs(): Record<string, OpeningSrsRecord> {
  try {
    const raw = localStorage.getItem(OPENING_SRS_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function recordOpeningPracticeResult(
  openingId: string,
  mistakesInRun: number,
): Record<string, OpeningSrsRecord> {
  const all = loadOpeningSrs();
  const prev = all[openingId] || {
    openingId,
    repetitions: 0,
    intervalDays: 0,
    easeFactor: 2.5,
    nextDueAt: 0,
    lastPracticedAt: 0,
    mistakesTotal: 0,
    mastered: false,
  };

  const now = Date.now();
  const quality = mistakesInRun === 0 ? 5 : mistakesInRun === 1 ? 3 : 1;

  let repetitions = prev.repetitions;
  let intervalDays = prev.intervalDays;
  let easeFactor = prev.easeFactor;

  if (quality >= 4) {
    repetitions += 1;
    intervalDays = repetitions === 1 ? 1 : repetitions === 2 ? 4 : Math.round(intervalDays * easeFactor);
  } else {
    repetitions = 0;
    intervalDays = 0.25; // Due again in 6 hours when mistakes occur
  }

  easeFactor = Math.max(1.3, easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));

  const updated: OpeningSrsRecord = {
    openingId,
    repetitions,
    intervalDays,
    easeFactor,
    nextDueAt: now + intervalDays * 24 * 60 * 60 * 1000,
    lastPracticedAt: now,
    mistakesTotal: prev.mistakesTotal + mistakesInRun,
    mastered: repetitions >= 1 && mistakesInRun === 0,
  };

  const nextAll = { ...all, [openingId]: updated };
  try {
    localStorage.setItem(OPENING_SRS_KEY, JSON.stringify(nextAll));
  } catch {
    // Ignore
  }
  return nextAll;
}

export type LessonProgressMap = Record<string, string[]>; // lessonId -> completed challengeIds

const LESSON_PROGRESS_KEY = 'chessmentor_lesson_progress_v1';

export function loadLessonProgress(): LessonProgressMap {
  try {
    const raw = localStorage.getItem(LESSON_PROGRESS_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function markLessonChallengeDone(
  lessonId: string,
  challengeId: string,
): LessonProgressMap {
  const current = loadLessonProgress();
  const list = current[lessonId] || [];
  if (list.includes(challengeId)) return current;
  const updated = { ...current, [lessonId]: [...list, challengeId] };
  try {
    localStorage.setItem(LESSON_PROGRESS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}



