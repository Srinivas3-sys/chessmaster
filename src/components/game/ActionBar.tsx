import React from 'react';
import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  RefreshCw,
  Lightbulb,
  Undo2,
  Flag,
  Handshake,
  Settings,
} from 'lucide-react';

interface ActionBarProps {
  canGoBack: boolean;
  canGoForward: boolean;
  onFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLast: () => void;
  onFlip: () => void;
  onHint: () => void;
  onTakeback: () => void;
  onResign: () => void;
  onOfferDraw: () => void;
  onOpenSettings: () => void;
  isGameActive: boolean;
  canTakeback: boolean;
  hintLoading?: boolean;
}

export const ActionBar: React.FC<ActionBarProps> = ({
  canGoBack,
  canGoForward,
  onFirst,
  onPrev,
  onNext,
  onLast,
  onFlip,
  onHint,
  onTakeback,
  onResign,
  onOfferDraw,
  onOpenSettings,
  isGameActive,
  canTakeback,
  hintLoading = false,
}) => {
  return (
    <div className="border-t border-[#3A3733]/70 bg-[#211F1C] p-2.5 space-y-2">
      {/* Row 1: Navigation + Flip Board */}
      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={onFirst}
          disabled={!canGoBack}
          className="cm-btn-dark flex items-center justify-center py-2 disabled:opacity-35 cursor-pointer"
          title="First move"
          aria-label="First move"
        >
          <ChevronsLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onPrev}
          disabled={!canGoBack}
          className="cm-btn-dark flex items-center justify-center py-2 disabled:opacity-35 cursor-pointer"
          title="Previous move"
          aria-label="Previous move"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!canGoForward}
          className="cm-btn-dark flex items-center justify-center py-2 disabled:opacity-35 cursor-pointer"
          title="Next move"
          aria-label="Next move"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onLast}
          disabled={!canGoForward}
          className="cm-btn-dark flex items-center justify-center py-2 disabled:opacity-35 cursor-pointer"
          title="Latest move"
          aria-label="Latest move"
        >
          <ChevronsRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onFlip}
          className="cm-btn-dark flex items-center justify-center py-2 cursor-pointer"
          title="Flip board"
          aria-label="Flip board"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {/* Row 2: Hint, Takeback, Draw, Resign, Settings */}
      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={onHint}
          disabled={!isGameActive || hintLoading}
          className="cm-btn-dark flex items-center justify-center gap-1 py-2 text-xs text-[#F5C451] cursor-pointer"
          title="Show Stockfish Hint"
        >
          <Lightbulb className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{hintLoading ? '...' : 'Hint'}</span>
        </button>
        <button
          type="button"
          onClick={onTakeback}
          disabled={!isGameActive || !canTakeback}
          className="cm-btn-dark flex items-center justify-center gap-1 py-2 text-xs cursor-pointer"
          title="Takeback last move"
        >
          <Undo2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Undo</span>
        </button>
        <button
          type="button"
          onClick={onOfferDraw}
          disabled={!isGameActive}
          className="cm-btn-dark flex items-center justify-center gap-1 py-2 text-xs cursor-pointer"
          title="Offer Draw"
        >
          <Handshake className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Draw</span>
        </button>
        <button
          type="button"
          onClick={onResign}
          disabled={!isGameActive}
          className="cm-btn-dark flex items-center justify-center gap-1 py-2 text-xs text-[#E57373] cursor-pointer"
          title="Resign game"
        >
          <Flag className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Resign</span>
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="cm-btn-dark flex items-center justify-center py-2 text-xs cursor-pointer"
          title="Board & Sound Settings"
          aria-label="Settings"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
