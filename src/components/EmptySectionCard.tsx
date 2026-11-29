import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { playClick } from '../utils/soundEffects';

export interface EmptySectionCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  primaryCtaLabel: string;
  primaryCtaTo?: string;
  onPrimaryAction?: () => void;
  secondaryCtaLabel?: string;
  secondaryCtaTo?: string;
  onSecondaryAction?: () => void;
}

export function EmptySectionCard({
  icon,
  title,
  description,
  primaryCtaLabel,
  primaryCtaTo,
  onPrimaryAction,
  secondaryCtaLabel,
  secondaryCtaTo,
  onSecondaryAction,
}: EmptySectionCardProps) {
  return (
    <div className="bg-[#0B1120]/80 border border-dashed border-[#22D3EE]/25 rounded-xl p-6 sm:p-8 text-center space-y-3">
      <div className="w-11 h-11 rounded-xl bg-[#22D3EE]/10 border border-[#22D3EE]/25 text-[#22D3EE] mx-auto flex items-center justify-center">
        {icon}
      </div>
      <h2 className="font-display text-lg font-bold text-[#F8FAFC]">{title}</h2>
      <p className="text-sm text-[#94A3B8] max-w-md mx-auto leading-relaxed">{description}</p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        {primaryCtaTo ? (
          <Link
            to={primaryCtaTo}
            onClick={() => {
              playClick();
              onPrimaryAction?.();
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white transition-colors"
          >
            {primaryCtaLabel}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              playClick();
              onPrimaryAction?.();
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-[#F97316] hover:bg-[#EA580C] text-white transition-colors"
          >
            {primaryCtaLabel}
          </button>
        )}

        {secondaryCtaLabel &&
          (secondaryCtaTo ? (
            <Link
              to={secondaryCtaTo}
              onClick={() => {
                playClick();
                onSecondaryAction?.();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-[#22D3EE]/30 bg-[#0F172A] text-[#22D3EE] hover:border-[#22D3EE]/70 transition-colors"
            >
              {secondaryCtaLabel}
            </Link>
          ) : onSecondaryAction ? (
            <button
              type="button"
              onClick={() => {
                playClick();
                onSecondaryAction();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-[#22D3EE]/30 bg-[#0F172A] text-[#22D3EE] hover:border-[#22D3EE]/70 transition-colors"
            >
              {secondaryCtaLabel}
            </button>
          ) : null)}
      </div>
    </div>
  );
}
