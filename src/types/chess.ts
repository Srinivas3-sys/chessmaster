export type NavSection =
  | 'home'
  | 'play'
  | 'puzzles'
  | 'learn'
  | 'openings'
  | 'analysis'
  | 'review'
  | 'progress'
  | 'settings';

export type BoardThemeId = 'green' | 'brown' | 'blue' | 'gray' | 'wood';

export type PieceColor = 'w' | 'b';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface BotProfile {
  id: string;
  name: string;
  title?: string;
  rating: number;
  category: 'Beginner' | 'Casual' | 'Club' | 'Strong' | 'Expert' | 'Master';
  flag: string;
  tagline: string;
  avatarBg: string;
  avatarEmoji: string;
  skillLevel: number;
  depth: number;
  moveTimeMs: number;
  uciElo?: number;
  /** Controlled randomness for lower-rated bots (0 = always best, higher = occasional human-like slips) */
  blunderRate: number;
}

export interface TimeControl {
  id: string;
  label: string;
  category: 'Bullet' | 'Blitz' | 'Rapid' | 'Classical' | 'Untimed';
  initialSeconds: number;
  incrementSeconds: number;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  /** Centipawns from White's perspective */
  cp?: number;
  /** Mate in N moves from White's perspective (+White mates, -Black mates) */
  mate?: number;
  pv: string[];
  bestMoveUci: string;
}

export interface EngineEvaluation {
  fen: string;
  depth: number;
  lines: EngineLine[];
  /** Best score from White's perspective in centipawns (clamped for mate) */
  cp: number;
  mate?: number;
  bestMoveUci: string;
}

export interface PlayedMove {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  captured?: string;
  promotion?: string;
  isCheck: boolean;
  isCheckmate: boolean;
  classification?: MoveClassification;
  evalCp?: number;
  evalMate?: number;
  bestMoveUci?: string;
  bestMoveSan?: string;
  winPercentBefore?: number;
  winPercentAfter?: number;
}

export interface GameResult {
  winner: PieceColor | 'draw';
  reason: 'checkmate' | 'resignation' | 'timeout' | 'stalemate' | 'draw_agreement' | 'repetition' | 'insufficient_material' | 'fifty_move';
  label: string;
  sublabel: string;
}

export interface SavedGame {
  id: string;
  createdAt: number;
  playerColor: PieceColor;
  whiteName: string;
  whiteRating: number;
  blackName: string;
  blackRating: number;
  botId?: string;
  timeControlLabel: string;
  openingName: string;
  pgn: string;
  result: GameResult;
  moves: PlayedMove[];
  whiteAccuracy?: number;
  blackAccuracy?: number;
}

export type CoachLevel = 'beginner' | 'intermediate' | 'advanced';
export type CoachProvider = 'gemini' | 'ollama' | 'template';

export interface UserSettings {
  boardTheme: BoardThemeId;
  soundEnabled: boolean;
  showEvalBar: boolean;
  showCoordinates: boolean;
  highlightLegalMoves: boolean;
  enablePremoves: boolean;
  animationSpeedMs: number;
  coachLevel: CoachLevel;
  coachProvider: CoachProvider;
  ollamaUrl: string;
  ollamaModel: string;
  playerName: string;
  playerRating: number;
}
