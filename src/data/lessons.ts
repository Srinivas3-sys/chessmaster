import type { PieceColor } from '../types/chess';

export interface LessonChallenge {
  id: string;
  fen: string;
  orientation: PieceColor;
  expectedUci: string;
  prompt: string;
  explanation: string;
  hintSquares?: string[];
}

export interface LessonItem {
  id: string;
  title: string;
  level: 'Beginner' | 'Intermediate';
  category: string;
  durationMin: number;
  description: string;
  icon: string;
  challenges: LessonChallenge[];
}

export const LESSONS: LessonItem[] = [
  {
    id: 'beg-center',
    title: 'Controlling the Center',
    level: 'Beginner',
    category: 'Opening Principles',
    durationMin: 4,
    description: 'Learn why d4, e4, d5, and e5 are the most valuable squares on the board and how to fight for them from move 1.',
    icon: '🎯',
    challenges: [
      {
        id: 'beg-center-1',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        orientation: 'w',
        expectedUci: 'e2e4',
        prompt: 'Push your King pawn two squares to claim the center and open lines for your bishop and queen.',
        explanation: '1. e4 controls d5 and f5 while immediately freeing both your queen and light-squared bishop.',
        hintSquares: ['e4', 'd5', 'f5'],
      },
      {
        id: 'beg-center-2',
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        orientation: 'w',
        expectedUci: 'g1f3',
        prompt: 'Develop your kingside knight toward the center while attacking Black’s e5 pawn.',
        explanation: '2. Nf3 develops a minor piece toward the center with a direct threat against e5!',
        hintSquares: ['f3', 'e5'],
      },
      {
        id: 'beg-center-3',
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 4',
        orientation: 'w',
        expectedUci: 'c2c3',
        prompt: 'Prepare a strong d4 central pawn push by supporting it with your c-pawn.',
        explanation: 'c3 prepares to build an ideal e4+d4 central pawn duo while giving your bishop a safe retreat on c2.',
        hintSquares: ['c3', 'd4'],
      },
    ],
  },
  {
    id: 'beg-king-safety',
    title: 'King Safety & Castling',
    level: 'Beginner',
    category: 'Opening Principles',
    durationMin: 4,
    description: 'Tuck your king behind a wall of pawns and bring your rook into the game in a single move.',
    icon: '🏰',
    challenges: [
      {
        id: 'beg-king-1',
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
        orientation: 'w',
        expectedUci: 'e1g1',
        prompt: 'Castle kingside right now to safeguard your king and connect your rook toward the e-file.',
        explanation: 'Kingside castling (O-O) moves your king out of the central danger zone and activates your h1 rook.',
        hintSquares: ['g1', 'f1'],
      },
      {
        id: 'beg-king-2',
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 b kq - 0 5',
        orientation: 'b',
        expectedUci: 'e8g8',
        prompt: 'Now play Black: castle kingside to keep your king safe!',
        explanation: 'Black castles behind the f7-g7-h7 pawn shield before central lines open up.',
        hintSquares: ['g8', 'f8'],
      },
      {
        id: 'beg-king-3',
        fen: 'r3k2r/ppp2ppp/2n1bn2/3qp3/3P4/2N1B3/PPPQ1PPP/R3K2R w KQkq - 0 9',
        orientation: 'w',
        expectedUci: 'e1c1',
        prompt: 'Castle queenside so your rook immediately lands on the open d-file opposing Black’s queen!',
        explanation: 'Queenside castling (O-O-O) tucks your king to c1 AND places your rook on d1 with tempo!',
        hintSquares: ['c1', 'd1'],
      },
    ],
  },
  {
    id: 'beg-hanging',
    title: 'Spotting Hanging Pieces',
    level: 'Beginner',
    category: 'Tactics',
    durationMin: 5,
    description: 'Win free material by scanning for undefended enemy pieces after every opponent move.',
    icon: '👀',
    challenges: [
      {
        id: 'beg-hang-1',
        fen: 'r1bqkb1r/pppp1ppp/2n5/4p3/4n3/3P1N2/PPP2PPP/RNBQKB1R w KQkq - 0 4',
        orientation: 'w',
        expectedUci: 'd3e4',
        prompt: 'Black’s knight just jumped onto e4 without support. Capture the free piece!',
        explanation: 'Always check whether an opponent’s forward piece is defended. dxe4 wins a clean knight!',
        hintSquares: ['e4'],
      },
      {
        id: 'beg-hang-2',
        fen: 'r3k2r/ppp2ppp/2n1bn2/3q4/3P4/2N5/PP2BPPP/R1BQ1RK1 w kq - 0 10',
        orientation: 'w',
        expectedUci: 'c3d5',
        prompt: 'Black’s queen stepped onto d5 where it is attacked — win the queen!',
        explanation: 'Nxd5 wins the Black queen cleanly for free because your d5 square is well supported.',
        hintSquares: ['d5'],
      },
      {
        id: 'beg-hang-3',
        fen: 'r2qk2r/ppp2ppp/2n5/2b1p1B1/4P3/2NP4/PPP2PPP/R2QK2R b KQkq - 0 8',
        orientation: 'b',
        expectedUci: 'd8g5',
        prompt: 'Playing as Black: White left the bishop on g5 completely undefended. Capture it!',
        explanation: 'Qxg5 scoops up the loose bishop for free while activating your queen.',
        hintSquares: ['g5'],
      },
    ],
  },
  {
    id: 'beg-checkmates',
    title: 'Essential Checkmate Patterns',
    level: 'Beginner',
    category: 'Checkmate',
    durationMin: 5,
    description: 'Master the Back Rank Mate, Queen Kiss of Death, and f7 mating strikes.',
    icon: '👑',
    challenges: [
      {
        id: 'beg-mate-1',
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
        orientation: 'w',
        expectedUci: 'd1d8',
        prompt: 'Black’s king is trapped behind its own pawns. Deliver Back Rank Checkmate!',
        explanation: 'Rd8# checkmates immediately because the f7, g7, and h7 pawns block the king’s escape.',
        hintSquares: ['d8'],
      },
      {
        id: 'beg-mate-2',
        fen: '4k3/3Q4/4K3/8/8/8/8/8 w - - 0 1',
        orientation: 'w',
        expectedUci: 'd7e7',
        prompt: 'Your king guards e7 — deliver the Kiss of Death checkmate with your queen!',
        explanation: 'Qe7# takes away every escape square while protected by your king on e6.',
        hintSquares: ['e7'],
      },
      {
        id: 'beg-mate-3',
        fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
        orientation: 'w',
        expectedUci: 'h5f7',
        prompt: 'Your bishop and queen both target f7. Finish the game with checkmate!',
        explanation: 'Qxf7# is checkmate — the bishop on c4 protects the queen so Black’s king cannot capture.',
        hintSquares: ['f7'],
      },
    ],
  },
  {
    id: 'int-pins',
    title: 'Mastering Pins',
    level: 'Intermediate',
    category: 'Tactics',
    durationMin: 5,
    description: 'Freeze enemy defenders in place against their king or queen, then pile up pressure on the pinned piece.',
    icon: '📌',
    challenges: [
      {
        id: 'int-pin-1',
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
        orientation: 'w',
        expectedUci: 'f1b5',
        prompt: 'Pin Black’s knight to the king using the Spanish Ruy Lopez bishop move!',
        explanation: 'Bb5 pins or pressures the c6 knight — the primary defender of Black’s e5 pawn.',
        hintSquares: ['b5', 'c6'],
      },
      {
        id: 'int-pin-2',
        fen: '6k1/3r1ppp/8/8/8/3Q4/5PPP/3R2K1 w - - 0 1',
        orientation: 'w',
        expectedUci: 'd3d7',
        prompt: 'Black’s rook on d7 is pinned to the back rank — win it cleanly!',
        explanation: 'Qxd7! wins a full rook because the d7 rook is supported by nothing and your d1 rook controls the file.',
        hintSquares: ['d7'],
      },
      {
        id: 'int-pin-3',
        fen: 'r1bq1rk1/ppp2ppp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R w KQ - 0 8',
        orientation: 'w',
        expectedUci: 'c4d5',
        prompt: 'Exploit the pressure on d5 — capture the centralized knight!',
        explanation: 'Bxd5! wins a piece cleanly because your bishop and queen work together against d5.',
        hintSquares: ['d5'],
      },
    ],
  },
  {
    id: 'int-forks',
    title: 'Deadly Knight Forks',
    level: 'Intermediate',
    category: 'Tactics',
    durationMin: 6,
    description: 'Use the knight’s unique jumping pattern to attack two high-value targets at once.',
    icon: '🐎',
    challenges: [
      {
        id: 'int-fork-1',
        fen: '4k3/8/8/8/4N3/8/8/3R2K1 w - - 0 1',
        orientation: 'w',
        expectedUci: 'e4f6',
        prompt: 'Find the checking knight jump that drives Black’s king back and sets up an unstoppable attack!',
        explanation: 'Nf6+ forces the king away while keeping full coordination with your rook on d1.',
        hintSquares: ['f6'],
      },
      {
        id: 'int-fork-2',
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
        orientation: 'w',
        expectedUci: 'f3g5',
        prompt: 'Launch the Knight Attack to threaten a devastating fork on f7!',
        explanation: 'Ng5 hits f7 with both knight and bishop, threatening Nxf7 forking queen and rook!',
        hintSquares: ['g5', 'f7'],
      },
      {
        id: 'int-fork-3',
        fen: 'r1b1k2r/ppppqppp/2n2n2/4p3/2B1P3/2NP1N2/PPP2bPP/R1BQK2R w KQkq - 0 7',
        orientation: 'w',
        expectedUci: 'e1f2',
        prompt: 'Recapture the bishop on f2 first — watch out for Black’s follow-up fork idea next move!',
        explanation: 'Kxf2 captures the sacrificing bishop; in real games, always look out for ...Ng4+ right after!',
        hintSquares: ['f2'],
      },
    ],
  },
  {
    id: 'int-deflection',
    title: 'Deflection & Skewers',
    level: 'Intermediate',
    category: 'Tactics',
    durationMin: 6,
    description: 'Force defending pieces away from their duties or skewer high-value targets along files and ranks.',
    icon: '⚡',
    challenges: [
      {
        id: 'int-defl-1',
        fen: '2r3k1/5ppp/8/8/1Q6/8/5PPP/1R4K1 w - - 0 1',
        orientation: 'w',
        expectedUci: 'b4b8',
        prompt: 'Deflect Black’s c8 rook from defending the back rank with a forcing queen sacrifice!',
        explanation: 'Qb8!! forces Rxb8, after which Rxb8# is Back Rank Checkmate!',
        hintSquares: ['b8'],
      },
      {
        id: 'int-defl-2',
        fen: '4k2q/8/8/8/8/8/8/R5K1 w - - 0 1',
        orientation: 'w',
        expectedUci: 'a1a8',
        prompt: 'Use a back-rank skewer to win Black’s queen on h8!',
        explanation: 'Ra8+ checks the king and skewers the queen behind it on h8 — next move Rxh8 wins the queen!',
        hintSquares: ['a8', 'h8'],
      },
      {
        id: 'int-defl-3',
        fen: '5rk1/4Qppp/3P4/1B6/8/8/5PPP/4R1K1 w - - 0 1',
        orientation: 'w',
        expectedUci: 'e7f8',
        prompt: 'Smash open the back rank by sacrificing your queen on f8!',
        explanation: 'Qxf8+! forces Kxf8, after which Re8# delivers checkmate protected by your b5 bishop!',
        hintSquares: ['f8', 'e8'],
      },
    ],
  },
  {
    id: 'int-endgames',
    title: 'Endgame Essentials',
    level: 'Intermediate',
    category: 'Endgames',
    durationMin: 5,
    description: 'Convert extra pawns into queens and seal out the enemy king with precise rook technique.',
    icon: '🏁',
    challenges: [
      {
        id: 'int-end-1',
        fen: '8/4P1k1/8/4K3/8/8/8/8 w - - 0 1',
        orientation: 'w',
        expectedUci: 'e7e8q',
        prompt: 'Push your passed pawn to the 8th rank and promote to a Queen!',
        explanation: 'Promoted to a Queen! Knowing when to push passed pawns decisively converts endgames cleanly.',
        hintSquares: ['e8'],
      },
      {
        id: 'int-end-2',
        fen: '4k3/8/4K3/8/8/8/6R1/8 w - - 0 1',
        orientation: 'w',
        expectedUci: 'g2g8',
        prompt: 'Your king holds direct opposition! Deliver checkmate on the back rank with your rook.',
        explanation: 'Opposition + Rook on the 8th rank (`Rg8#`) is the classic King-and-Rook checkmate pattern.',
        hintSquares: ['g8'],
      },
      {
        id: 'int-end-3',
        fen: '6k1/5p1p/6p1/8/8/1Q6/5PPP/4R1K1 w - - 0 1',
        orientation: 'w',
        expectedUci: 'e1e8',
        prompt: 'Seize the open file and drive the enemy king onto a vulnerable square!',
        explanation: 'Re8+ forces Kg7, after which Qc3+ attacks both the king and g7/f6!',
        hintSquares: ['e8'],
      },
    ],
  },
];
