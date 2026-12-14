import React from 'react';
import {
  Play,
  Puzzle,
  GraduationCap,
  BookOpen,
  Microscope,
  ShieldCheck,
  TrendingUp,
  Settings,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { NavSection } from '../../types/chess';
import { ChessMentorLogo } from './ChessMentorLogo';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'play', label: 'Play', icon: Play },
  { id: 'puzzles', label: 'Puzzles', icon: Puzzle },
  { id: 'learn', label: 'Learn', icon: GraduationCap },
  { id: 'openings', label: 'Openings', icon: BookOpen },
  { id: 'analysis', label: 'Analysis', icon: Microscope },
  { id: 'review', label: 'Game Review', icon: ShieldCheck },
  { id: 'progress', label: 'My Progress', icon: TrendingUp },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  playerName: string;
  playerRating: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onNavigate,
  collapsed,
  onToggleCollapse,
  playerName,
  playerRating,
}) => {
  return (
    <>
      {/* Desktop & Tablet Fixed Left Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-[#262421] border-r border-[#3A3733]/70 select-none transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[72px] lg:w-[212px]'
        }`}
      >
        {/* Top Logo */}
        <button
          onClick={() => onNavigate('home')}
          className="flex items-center justify-center lg:justify-start px-3.5 py-4 hover:bg-[#3C3A37]/40 transition-colors text-left cursor-pointer"
          title="ChessMentor Home"
        >
          <div className={collapsed ? 'block' : 'block lg:hidden'}>
            <ChessMentorLogo compact />
          </div>
          {!collapsed && (
            <div className="hidden lg:block">
              <ChessMentorLogo />
            </div>
          )}
        </button>

        {/* Nav Links */}
        <nav className="flex-1 px-2 py-1 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                title={item.label}
                className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] font-semibold transition-all duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-[#3C3A37] text-white shadow-inner'
                    : 'text-[#BABABA] hover:bg-[#3C3A37]/70 hover:text-white'
                } ${collapsed ? 'justify-center' : 'justify-center lg:justify-start'}`}
              >
                {isActive && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#81B64C]" />
                )}
                <Icon
                  className={`h-5 w-5 shrink-0 transition-colors ${
                    isActive ? 'text-[#81B64C]' : 'text-[#BABABA] group-hover:text-white'
                  }`}
                />
                {!collapsed && (
                  <span className="hidden lg:inline truncate">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Player Card & Collapse Toggle */}
        <div className="border-t border-[#3A3733]/70 p-2.5 space-y-2">
          <button
            onClick={() => onNavigate('progress')}
            className={`flex w-full items-center gap-2.5 rounded-lg p-2 hover:bg-[#3C3A37]/70 transition-colors cursor-pointer ${
              collapsed ? 'justify-center' : 'justify-center lg:justify-start'
            }`}
            title={`${playerName} (${playerRating})`}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#81B64C]/20 text-sm font-bold text-[#A3D160] ring-1 ring-[#81B64C]/40">
              {playerName.slice(0, 1).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="hidden lg:flex flex-col items-start min-w-0">
                <span className="text-[13px] font-bold text-white truncate max-w-[120px]">
                  {playerName}
                </span>
                <span className="text-[11px] font-semibold text-[#BABABA] tabular-nums">
                  Rapid {playerRating}
                </span>
              </div>
            )}
          </button>

          <button
            onClick={onToggleCollapse}
            className="hidden lg:flex w-full items-center justify-center gap-2 rounded-lg py-1.5 text-xs font-semibold text-[#BABABA] hover:bg-[#3C3A37] hover:text-white transition-colors cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around bg-[#262421] border-t border-[#3A3733] px-1 py-1.5 safe-area-pb"
        aria-label="Mobile navigation"
      >
        {[
          { id: 'home' as NavSection, label: 'Home', icon: GraduationCap },
          { id: 'play' as NavSection, label: 'Play', icon: Play },
          { id: 'puzzles' as NavSection, label: 'Puzzles', icon: Puzzle },
          { id: 'openings' as NavSection, label: 'Openings', icon: BookOpen },
          { id: 'review' as NavSection, label: 'Review', icon: ShieldCheck },
          { id: 'settings' as NavSection, label: 'More', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                isActive ? 'text-[#81B64C]' : 'text-[#BABABA] hover:text-white'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
