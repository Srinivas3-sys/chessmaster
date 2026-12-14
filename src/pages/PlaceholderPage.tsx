import React from 'react';
import { ArrowLeft, Wrench } from 'lucide-react';
import type { NavSection } from '../types/chess';

interface PlaceholderPageProps {
  title: string;
  phaseLabel: string;
  description: string;
  onNavigate: (section: NavSection) => void;
}

export const PlaceholderPage: React.FC<PlaceholderPageProps> = ({
  title,
  phaseLabel,
  description,
  onNavigate,
}) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[75vh] px-4 text-center">
      <div className="max-w-md rounded-2xl bg-[#262421] p-8 border border-[#3A3733] shadow-xl space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#81B64C]/15 text-[#A3D160] ring-1 ring-[#81B64C]/40">
          <Wrench className="h-7 w-7" />
        </div>
        <span className="inline-block rounded-full bg-[#3C3A37] px-3 py-1 text-xs font-bold text-[#A3D160]">
          {phaseLabel}
        </span>
        <h1 className="text-2xl font-extrabold text-white">{title}</h1>
        <p className="text-sm text-[#BABABA] leading-relaxed">{description}</p>
        <button
          type="button"
          onClick={() => onNavigate('play')}
          className="cm-btn-green inline-flex items-center gap-2 px-5 py-2.5 text-sm cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Play Board</span>
        </button>
      </div>
    </div>
  );
};
