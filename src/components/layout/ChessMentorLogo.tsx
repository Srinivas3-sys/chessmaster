import React from 'react';

interface ChessMentorLogoProps {
  compact?: boolean;
}

export const ChessMentorLogo: React.FC<ChessMentorLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#81B64C]/15 ring-1 ring-[#81B64C]/40">
        <svg
          viewBox="0 0 36 36"
          className="h-7 w-7"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Graduation mortarboard cap subtle top accent */}
          <path
            d="M18 3L29 7.5L18 12L7 7.5L18 3Z"
            fill="#A3D160"
          />
          {/* Stylized knight head */}
          <path
            d="M12 29.5H25.5V27C25.5 27 24 23.5 23.8 19.5C23.6 16.5 25.5 14 25.5 12.2C25.5 10.6 24 9.5 22 9.5L19.5 11.2L15.5 11.8L11.2 16.5C10.5 17.2 10.8 18.6 11.8 19L15.2 19.8L17.4 18.3C17.4 18.3 16.5 21.5 13.8 24.2C12.6 25.4 12 27 12 29.5Z"
            fill="#81B64C"
            stroke="#1E1C19"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="15.8" cy="14.7" r="1.1" fill="#1E1C19" />
          <rect x="10.5" y="29.5" width="16.5" height="2.6" rx="1.2" fill="#A3D160" />
        </svg>
      </div>
      {!compact && (
        <span className="text-[19px] font-extrabold tracking-tight text-white">
          Chess<span className="text-[#81B64C]">Mentor</span>
        </span>
      )}
    </div>
  );
};
