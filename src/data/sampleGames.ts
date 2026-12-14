import type { SavedGame } from '../types/chess';
import { parsePgnToSavedGame } from '../engine/gameReviewer';

const SAMPLE_PGNS: {
  id: string;
  pgn: string;
  whiteName: string;
  whiteRating: number;
  blackName: string;
  blackRating: number;
  timeControlLabel: string;
}[] = [
  {
    id: 'sample-opera-game',
    whiteName: 'Paul Morphy',
    whiteRating: 2450,
    blackName: 'Duke Karl & Count Isouard',
    blackRating: 1650,
    timeControlLabel: 'Classical',
    pgn: `[Event "Opera Game"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'sample-italian-tactic',
    whiteName: 'Coach Maya',
    whiteRating: 1200,
    blackName: 'Club Challenger',
    blackRating: 1180,
    timeControlLabel: '10 min',
    pgn: `[Event "Italian Tactical Battle"]
[White "Coach Maya"]
[Black "Club Challenger"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Nc3 Nxe4 8. O-O Nxc3 9. bxc3 Bxc3 10. Qb3 Bxa1 11. Bxf7+ Kf8 12. Bg5 Ne7 13. Ne5 d5 14. Qf3 Bf5 15. Be6 1-0`,
  },
  {
    id: 'sample-sicilian-miniature',
    whiteName: 'Viktor',
    whiteRating: 1600,
    blackName: 'You',
    blackRating: 1520,
    timeControlLabel: '5 min',
    pgn: `[Event "Sicilian Attack"]
[White "Viktor"]
[Black "You"]
[Result "0-1"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5 e6 7. f4 Qb6 8. Qd2 Qxb2 9. Rb1 Qa3 10. f5 Nc6 11. fxe6 fxe6 12. Nxc6 bxc6 13. e5 dxe5 14. Bxf6 gxf6 15. Ne4 Be7 16. Be2 O-O 0-1`,
  },
];

export function getSampleGames(): SavedGame[] {
  const list: SavedGame[] = [];
  for (const s of SAMPLE_PGNS) {
    const parsed = parsePgnToSavedGame(s.pgn, {
      id: s.id,
      whiteName: s.whiteName,
      whiteRating: s.whiteRating,
      blackName: s.blackName,
      blackRating: s.blackRating,
      playerColor: 'w',
      timeControlLabel: s.timeControlLabel,
    });
    if (parsed) list.push(parsed);
  }
  return list;
}
