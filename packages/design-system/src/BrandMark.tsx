import React from 'react';

export const BrandMark: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="10" y="42" width="44" height="11" rx="2" fill="#24231F" className="dark:fill-[#FAF8F1]" />
    <rect x="15" y="28" width="34" height="11" rx="2" fill="#E8D99C" stroke="#24231F" strokeWidth="2.5" className="dark:stroke-[#FAF8F1]" />
    <rect x="21" y="15" width="22" height="10" rx="2" fill="#F2E8C8" stroke="#24231F" strokeWidth="2.5" className="dark:stroke-[#FAF8F1]" />
    <line x1="32" y1="8" x2="32" y2="15" stroke="#24231F" strokeWidth="2.5" strokeLinecap="round" className="dark:stroke-[#FAF8F1]" />
  </svg>
);

export const StudyCakeWordmark: React.FC<{ onClick?: () => void }> = ({ onClick }) => (
  <span
    onClick={onClick}
    className="inline-flex items-center gap-2.5 font-editorial text-xl tracking-tight text-[#24231F] dark:text-[#FAF8F1] whitespace-nowrap shrink-0 select-none"
  >
    <BrandMark className="w-6 h-6 shrink-0" />
    <span>STUDY CAKE</span>
  </span>
);
