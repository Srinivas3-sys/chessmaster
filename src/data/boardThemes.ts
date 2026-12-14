import type { BoardThemeId } from '../types/chess';

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  lightSquare: string;
  darkSquare: string;
  lightCoordColor: string;
  darkCoordColor: string;
  lastMoveHighlight: string;
  selectedSquareHighlight: string;
  boardBackground?: string;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  green: {
    id: 'green',
    name: 'Classic Green',
    lightSquare: '#EBECD0',
    darkSquare: '#779556',
    lightCoordColor: '#779556',
    darkCoordColor: '#EBECD0',
    lastMoveHighlight: 'rgba(245, 246, 130, 0.55)',
    selectedSquareHighlight: 'rgba(245, 246, 130, 0.65)',
  },
  brown: {
    id: 'brown',
    name: 'Classic Brown',
    lightSquare: '#F0D9B5',
    darkSquare: '#B58863',
    lightCoordColor: '#B58863',
    darkCoordColor: '#F0D9B5',
    lastMoveHighlight: 'rgba(245, 246, 130, 0.5)',
    selectedSquareHighlight: 'rgba(245, 246, 130, 0.65)',
  },
  blue: {
    id: 'blue',
    name: 'Tournament Blue',
    lightSquare: '#DEE3E6',
    darkSquare: '#8CA2AD',
    lightCoordColor: '#69808C',
    darkCoordColor: '#DEE3E6',
    lastMoveHighlight: 'rgba(173, 216, 230, 0.55)',
    selectedSquareHighlight: 'rgba(130, 195, 245, 0.6)',
  },
  gray: {
    id: 'gray',
    name: 'Slate Gray',
    lightSquare: '#E0E0E0',
    darkSquare: '#8B8B8B',
    lightCoordColor: '#6B6B6B',
    darkCoordColor: '#E8E8E8',
    lastMoveHighlight: 'rgba(245, 246, 130, 0.48)',
    selectedSquareHighlight: 'rgba(245, 246, 130, 0.62)',
  },
  wood: {
    id: 'wood',
    name: 'Walnut Wood',
    lightSquare: '#E5C69A',
    darkSquare: '#96633B',
    lightCoordColor: '#7B4E2A',
    darkCoordColor: '#E5C69A',
    lastMoveHighlight: 'rgba(245, 232, 118, 0.52)',
    selectedSquareHighlight: 'rgba(245, 232, 118, 0.64)',
  },
};

export const BOARD_THEME_LIST = Object.values(BOARD_THEMES);
