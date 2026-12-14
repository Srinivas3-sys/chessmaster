import type { PieceColor, SavedGame } from '../types/chess';
import { parsePgnToSavedGame } from '../engine/gameReviewer';

export interface ImportedGameSummary {
  id: string;
  source: 'lichess' | 'chesscom';
  whiteName: string;
  whiteRating: number;
  blackName: string;
  blackRating: number;
  resultLabel: string;
  timeControl: string;
  playedAt: number;
  openingName?: string;
  pgn: string;
}

export async function fetchLichessGames(
  username: string,
  max = 10,
): Promise<ImportedGameSummary[]> {
  const cleanUser = username.trim();
  if (!cleanUser) throw new Error('Please enter a Lichess username.');

  const url = `https://lichess.org/api/games/user/${encodeURIComponent(
    cleanUser,
  )}?max=${max}&pgnInJson=true&opening=true`;

  const res = await fetch(url, {
    headers: { Accept: 'application/x-ndjson' },
  });

  if (res.status === 404) {
    throw new Error(`Lichess user "${cleanUser}" not found.`);
  }
  if (!res.ok) {
    throw new Error(`Lichess API returned HTTP ${res.status}.`);
  }

  const text = await res.text();
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ImportedGameSummary[] = [];
  for (const line of lines) {
    try {
      const g = JSON.parse(line);
      if (!g.pgn) continue;
      const whiteName = g.players?.white?.user?.name || 'White';
      const blackName = g.players?.black?.user?.name || 'Black';
      const whiteRating = g.players?.white?.rating || 1500;
      const blackRating = g.players?.black?.rating || 1500;
      const winner = g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '½-½';

      results.push({
        id: `lichess-${g.id}`,
        source: 'lichess',
        whiteName,
        whiteRating,
        blackName,
        blackRating,
        resultLabel: winner,
        timeControl: g.speed || 'rapid',
        playedAt: g.createdAt || Date.now(),
        openingName: g.opening?.name,
        pgn: g.pgn,
      });
    } catch {
      // Skip malformed NDJSON line
    }
  }

  return results;
}

export async function fetchChessComGames(
  username: string,
  max = 10,
): Promise<ImportedGameSummary[]> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser) throw new Error('Please enter a Chess.com username.');

  const archivesRes = await fetch(
    `https://api.chess.com/pub/player/${encodeURIComponent(cleanUser)}/games/archives`,
  );
  if (archivesRes.status === 404) {
    throw new Error(`Chess.com user "${cleanUser}" not found.`);
  }
  if (!archivesRes.ok) {
    throw new Error(`Chess.com API returned HTTP ${archivesRes.status}.`);
  }

  const archivesJson = (await archivesRes.json()) as { archives?: string[] };
  const archives = archivesJson.archives || [];
  if (archives.length === 0) {
    return [];
  }

  // Fetch latest archive (and previous if needed to get up to `max` games)
  const collected: ImportedGameSummary[] = [];
  for (let i = archives.length - 1; i >= 0 && collected.length < max; i--) {
    const monthRes = await fetch(archives[i]);
    if (!monthRes.ok) continue;
    const monthData = (await monthRes.json()) as {
      games?: Array<{
        url?: string;
        pgn?: string;
        time_class?: string;
        end_time?: number;
        white?: { username?: string; rating?: number; result?: string };
        black?: { username?: string; rating?: number; result?: string };
      }>;
    };

    const games = (monthData.games || []).slice().reverse();
    for (const g of games) {
      if (!g.pgn) continue;
      const whiteName = g.white?.username || 'White';
      const blackName = g.black?.username || 'Black';
      const wWin = g.white?.result === 'win';
      const bWin = g.black?.result === 'win';
      const resultLabel = wWin ? '1-0' : bWin ? '0-1' : '½-½';

      collected.push({
        id: `chesscom-${g.end_time || collected.length}-${whiteName}`,
        source: 'chesscom',
        whiteName,
        whiteRating: g.white?.rating || 1500,
        blackName,
        blackRating: g.black?.rating || 1500,
        resultLabel,
        timeControl: g.time_class || 'rapid',
        playedAt: (g.end_time || 0) * 1000 || Date.now(),
        pgn: g.pgn,
      });
      if (collected.length >= max) break;
    }
  }

  return collected;
}

export function importedSummaryToSavedGame(
  summary: ImportedGameSummary,
  searchedUsername: string,
): SavedGame | null {
  const lower = searchedUsername.trim().toLowerCase();
  const playerColor: PieceColor =
    summary.blackName.toLowerCase() === lower ? 'b' : 'w';

  return parsePgnToSavedGame(summary.pgn, {
    id: summary.id,
    whiteName: summary.whiteName,
    whiteRating: summary.whiteRating,
    blackName: summary.blackName,
    blackRating: summary.blackRating,
    playerColor,
    timeControlLabel: summary.timeControl,
  });
}
