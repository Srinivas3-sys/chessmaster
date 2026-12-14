import React, { useState, useRef, useEffect } from 'react';
import { Send, Lightbulb, Sparkles, Play, RotateCcw, Loader2 } from 'lucide-react';
import type { CoachLevel, CoachProvider, MoveClassification } from '../../types/chess';
import type { ValidatedMoveStep } from '../../engine/evaluation';

export interface CoachChatMessage {
  id: string;
  role: 'coach' | 'user';
  title?: string;
  classification?: MoveClassification;
  text: string;
  lines?: ValidatedMoveStep[][];
  source?: 'gemini' | 'ollama' | 'engine';
}

interface CoachChatPanelProps {
  messages: CoachChatMessage[];
  loading: boolean;
  hintStep: 0 | 1 | 2 | 3;
  canHint: boolean;
  coachLevel: CoachLevel;
  coachProvider: CoachProvider;
  onChangeLevel: (level: CoachLevel) => void;
  onRequestHint: () => void;
  onSendQuestion: (question: string) => void;
  onPreviewLineStep: (step: ValidatedMoveStep | null) => void;
  activePreviewStep: ValidatedMoveStep | null;
}

const VERDICT_PILL: Partial<Record<MoveClassification, { bg: string; fg: string }>> = {
  brilliant: { bg: '#1BADA6', fg: '#FFFFFF' },
  great: { bg: '#5B8BBF', fg: '#FFFFFF' },
  best: { bg: '#81B64C', fg: '#FFFFFF' },
  excellent: { bg: '#96BC4B', fg: '#FFFFFF' },
  good: { bg: '#7FA650', fg: '#FFFFFF' },
  inaccuracy: { bg: '#F7C631', fg: '#1E1C19' },
  mistake: { bg: '#E6912C', fg: '#FFFFFF' },
  miss: { bg: '#E06C50', fg: '#FFFFFF' },
  blunder: { bg: '#CA3431', fg: '#FFFFFF' },
};

const QUICK_PROMPTS = [
  "What's the threat?",
  "What's the plan?",
  'Explain simpler',
  "I didn't get it",
];

export const CoachChatPanel: React.FC<CoachChatPanelProps> = ({
  messages,
  loading,
  hintStep,
  canHint,
  coachLevel,
  coachProvider,
  onChangeLevel,
  onRequestHint,
  onSendQuestion,
  onPreviewLineStep,
  activePreviewStep,
}) => {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setInput('');
    onSendQuestion(trimmed);
  };

  const hintLabel =
    hintStep === 0
      ? 'Hint (1/3 Idea)'
      : hintStep === 1
        ? 'Hint (2/3 Piece)'
        : hintStep === 2
          ? 'Hint (3/3 Move)'
          : 'Hint Shown (3/3)';

  return (
    <div className="flex flex-col h-full bg-[#262421]">
      {/* Coach Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#1F1D1A] border-b border-[#3A3733]/70">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3D7A8A] text-base shadow-inner">
            🎓
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold text-white">Coach Maya</span>
              <span className="rounded bg-[#3C3A37] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#A3D160]">
                {coachProvider === 'gemini' ? 'Gemini / SF' : coachProvider === 'ollama' ? 'Ollama / SF' : 'Stockfish'}
              </span>
            </div>
            <div className="text-[10px] text-[#BABABA] truncate">
              Stockfish-grounded • 100% legal moves
            </div>
          </div>
        </div>

        <select
          value={coachLevel}
          onChange={(e) => onChangeLevel(e.target.value as CoachLevel)}
          className="rounded-md bg-[#2C2A26] border border-[#3A3733] px-2 py-1 text-[11px] font-bold text-white focus:border-[#81B64C] focus:outline-none cursor-pointer"
          aria-label="Coach explanation level"
        >
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
      </div>

      {/* Previewing line banner */}
      {activePreviewStep && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#81B64C]/20 border-b border-[#81B64C]/40">
          <span className="text-[11px] font-bold text-[#A3D160] truncate">
            Previewing {activePreviewStep.san} ({activePreviewStep.from} → {activePreviewStep.to})
          </span>
          <button
            type="button"
            onClick={() => onPreviewLineStep(null)}
            className="inline-flex items-center gap-1 rounded bg-[#262421] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#3C3A37] cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            Live Board
          </button>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.map((msg) => {
          if (msg.role === 'user') {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-xl rounded-br-sm bg-[#3C3A37] px-3 py-2 text-xs font-medium text-white shadow">
                  {msg.text}
                </div>
              </div>
            );
          }

          const pill = msg.classification ? VERDICT_PILL[msg.classification] : undefined;

          return (
            <div key={msg.id} className="flex items-start gap-2">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#3D7A8A] text-xs">
                🎓
              </div>
              <div className="flex-1 min-w-0 rounded-xl rounded-tl-sm bg-[#1F1D1A] border border-[#3A3733]/70 p-2.5 space-y-1.5">
                {(msg.title || pill) && (
                  <div className="flex items-center justify-between gap-2">
                    {pill ? (
                      <span
                        className="inline-block rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
                        style={{ backgroundColor: pill.bg, color: pill.fg }}
                      >
                        {msg.title}
                      </span>
                    ) : (
                      <span className="text-[11px] font-extrabold text-[#A3D160] flex items-center gap-1">
                        <Sparkles className="h-3 w-3" />
                        {msg.title}
                      </span>
                    )}
                    {msg.source && (
                      <span className="text-[9px] font-semibold uppercase text-[#8E8B86]">
                        {msg.source}
                      </span>
                    )}
                  </div>
                )}

                <p className="text-xs leading-relaxed text-[#E8E6E3]">{msg.text}</p>

                {/* Clickable move lines */}
                {msg.lines && msg.lines.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {msg.lines.map((line, lineIdx) => (
                      <div
                        key={lineIdx}
                        className="flex flex-wrap items-center gap-1 rounded-md bg-[#262421] p-1.5 border border-[#3A3733]/50"
                      >
                        <Play className="h-3 w-3 text-[#81B64C] shrink-0 mr-0.5" />
                        {line.map((step, stepIdx) => {
                          const isSelected =
                            activePreviewStep?.fenAfter === step.fenAfter &&
                            activePreviewStep?.uci === step.uci;
                          return (
                            <button
                              key={`${step.uci}-${stepIdx}`}
                              type="button"
                              onClick={() =>
                                onPreviewLineStep(isSelected ? null : step)
                              }
                              className={`rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#81B64C] text-white'
                                  : 'bg-[#3C3A37] text-[#E8E6E3] hover:bg-[#4F4C48] hover:text-white'
                              }`}
                              title={`Preview ${step.san} (${step.from} → ${step.to}) on board`}
                            >
                              {step.san}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#BABABA] px-1">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#81B64C]" />
            <span>Analyzing position with Stockfish...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Progressive Hint + Quick Prompts + Question Form */}
      <div className="border-t border-[#3A3733]/70 bg-[#1F1D1A] p-2.5 space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={onRequestHint}
            disabled={!canHint || loading || hintStep >= 3}
            className="shrink-0 inline-flex items-center gap-1 rounded-md bg-[#81B64C]/20 hover:bg-[#81B64C]/30 border border-[#81B64C]/50 px-2.5 py-1 text-[11px] font-bold text-[#A3D160] disabled:opacity-40 cursor-pointer"
          >
            <Lightbulb className="h-3 w-3" />
            <span>{hintLabel}</span>
          </button>

          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onSendQuestion(q)}
              disabled={loading}
              className="shrink-0 rounded-md bg-[#2C2A26] hover:bg-[#3C3A37] border border-[#3A3733]/70 px-2 py-1 text-[11px] font-semibold text-[#BABABA] hover:text-white transition-colors cursor-pointer disabled:opacity-40"
            >
              {q}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Ask e.g. "Why not Nf3?" or "What is the plan?"'
            className="flex-1 rounded-lg bg-[#262421] border border-[#3A3733] px-3 py-1.5 text-xs text-white placeholder:text-[#7E7B76] focus:border-[#81B64C] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="cm-btn-green flex h-8 w-8 shrink-0 items-center justify-center rounded-lg cursor-pointer"
            aria-label="Send question to coach"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
