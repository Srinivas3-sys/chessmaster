import React, { useRef } from 'react';
import type { PlayedMove } from '../../types/chess';
import { cpToWinPercent } from '../../engine/evaluation';

interface EvalGraphProps {
  moves: PlayedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({ moves, currentPly, onSelectPly }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = 340;
  const height = 74;

  const points: { ply: number; whitePct: number }[] = [{ ply: 0, whitePct: 50 }];
  for (const mv of moves) {
    const wp =
      mv.winPercentAfter !== undefined
        ? mv.winPercentAfter
        : mv.evalCp !== undefined || mv.evalMate !== undefined
          ? cpToWinPercent(mv.evalCp ?? 0, mv.evalMate)
          : 50;
    points.push({ ply: mv.ply, whitePct: wp });
  }

  const maxPly = Math.max(1, points.length - 1);

  const coords = points.map((pt, idx) => {
    const x = (idx / maxPly) * width;
    // whitePct 100 -> y=0 (top), whitePct 0 -> y=height (bottom)
    const y = ((100 - pt.whitePct) / 100) * height;
    return { x, y, ply: pt.ply };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;

  const clampedPly = Math.min(currentPly, coords.length - 1);
  const activeCoord = coords[clampedPly] || coords[0];

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const el = svgRef.current;
    if (!el || moves.length === 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetPly = Math.round(ratio * maxPly);
    onSelectPly(targetPly);
  };

  return (
    <div className="rounded-lg bg-[#1A1816] border border-[#3A3733]/70 overflow-hidden p-1.5">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        onClick={handleClick}
        className="w-full h-[68px] cursor-pointer block rounded"
        role="img"
        aria-label="Clickable game evaluation graph"
      >
        {/* Dark background (Black advantage zone) */}
        <rect x={0} y={0} width={width} height={height} fill="#181614" />

        {/* White advantage area fill */}
        <path d={areaPath} fill="#E9E9E4" fillOpacity={0.92} />

        {/* 50/50 Center equality line */}
        <line
          x1={0}
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="#6A6762"
          strokeWidth={1}
          strokeDasharray="3 3"
        />

        {/* Crisp evaluation curve */}
        <path d={linePath} fill="none" stroke="#81B64C" strokeWidth={1.6} />

        {/* Active ply vertical marker */}
        {activeCoord && (
          <>
            <line
              x1={activeCoord.x}
              y1={0}
              x2={activeCoord.x}
              y2={height}
              stroke="#A3D160"
              strokeWidth={1.8}
            />
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={3.5}
              fill="#81B64C"
              stroke="#FFFFFF"
              strokeWidth={1.2}
            />
          </>
        )}
      </svg>
    </div>
  );
};
