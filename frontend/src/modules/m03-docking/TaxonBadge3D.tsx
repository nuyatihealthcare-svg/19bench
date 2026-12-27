import React from 'react';
import { TAXON_META } from '../../data/module3DockingConfig';
import type { TargetPanelRecord } from '../../types/module3';

interface TaxonBadge3DProps {
  target: TargetPanelRecord;
}

export const TaxonBadge3D: React.FC<TaxonBadge3DProps> = ({ target }) => {
  const meta = TAXON_META[target.taxon_kingdom];

  const renderGlyph = () => {
    switch (target.taxon_kingdom) {
      case 'HUMAN':
        return (
          <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0">
            <defs>
              <radialGradient id="txHs" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stopColor="#72dce5" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#0B2A30" stopOpacity="0.95" />
              </radialGradient>
            </defs>
            <circle cx="24" cy="24" r="20" fill="url(#txHs)" stroke="#19515a" strokeWidth="1.2" />
            <circle cx="24" cy="14.5" r="4.8" fill="#e4ebf2" />
            <path d="M16 36 C16 25, 32 25, 32 36" fill="none" stroke="#e4ebf2" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M14 23 C18 20, 30 20, 34 23" fill="none" stroke="#72dce5" strokeWidth="1.4" strokeDasharray="2 2" />
          </svg>
        );
      case 'ANIMAL':
        return (
          <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0">
            <defs>
              <radialGradient id="txAn" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stopColor="#F5A623" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#241a09" stopOpacity="0.95" />
              </radialGradient>
            </defs>
            <circle cx="24" cy="24" r="20" fill="url(#txAn)" stroke="#6b4d16" strokeWidth="1.2" />
            <ellipse cx="24" cy="28" rx="9" ry="6.5" fill="#fde68a" />
            <circle cx="17" cy="20" r="3.2" fill="#fde68a" />
            <circle cx="31" cy="20" r="3.2" fill="#fde68a" />
            <circle cx="21" cy="27" r="1.1" fill="#101316" />
            <circle cx="27" cy="27" r="1.1" fill="#101316" />
          </svg>
        );
      case 'PLANT':
        return (
          <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0">
            <defs>
              <radialGradient id="txPl" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stopColor="#6ee0b0" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#102a21" stopOpacity="0.95" />
              </radialGradient>
            </defs>
            <circle cx="24" cy="24" r="20" fill="url(#txPl)" stroke="#266b51" strokeWidth="1.2" />
            <path d="M24 36 C24 22, 13 18, 15 12 C23 13, 28 20, 24 36 Z" fill="#a7f3d0" />
            <path d="M24 36 C24 25, 34 21, 33 15 C26 16, 23 23, 24 36 Z" fill="#6ee0b0" />
          </svg>
        );
      case 'MICROBE':
      default:
        return (
          <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0">
            <defs>
              <radialGradient id="txMb" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stopColor="#f28f9b" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#2a1216" stopOpacity="0.95" />
              </radialGradient>
            </defs>
            <circle cx="24" cy="24" r="20" fill="url(#txMb)" stroke="#6b2a34" strokeWidth="1.2" />
            <circle cx="24" cy="24" r="8.5" fill="none" stroke="#fecdd3" strokeWidth="1.8" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1={24 + Math.cos(rad) * 8.5}
                  y1={24 + Math.sin(rad) * 8.5}
                  x2={24 + Math.cos(rad) * 14}
                  y2={24 + Math.sin(rad) * 14}
                  stroke="#fecdd3"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        );
    }
  };

  return (
    <div
      className="flex items-start gap-2.5 p-2 border rounded-[2px]"
      style={{ backgroundColor: meta.bg, borderColor: meta.border }}
    >
      {renderGlyph()}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase" style={{ color: meta.color }}>
            {target.taxon_kingdom} · {target.organism_scientific}
          </span>
          <span className="px-1 py-0.5 text-[8.5px] font-mono border border-[#263340] bg-[#0b1016] text-[#b5c3d1]">
            {target.organism_common}
          </span>
        </div>
        <div className="text-[10px] text-[#d5e0eb] mt-0.5 leading-snug">
          {target.translational_gap_note}
        </div>
      </div>
    </div>
  );
};
