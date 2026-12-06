import type { ReactNode } from 'react';

interface ReusableCardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PADDING_CLASSES: Record<NonNullable<ReusableCardProps['padding']>, string> = {
  none: 'p-0',
  sm: 'p-5',
  md: 'p-6',
  lg: 'p-6 sm:p-8',
};

export function ReusableCard({
  children,
  className = '',
  interactive = false,
  padding = 'md',
}: ReusableCardProps) {
  return (
    <div
      className={`ui-theme-card backdrop-blur-xl border shadow-[0_10px_28px_-16px_rgba(14,35,78,0.14)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_34px_-16px_rgba(0,0,0,0.65)] transition-all duration-200 ${
        interactive
          ? 'ui-theme-card-interactive hover:shadow-[0_16px_38px_-14px_rgba(37,99,235,0.18)] hover:-translate-y-0.5'
          : ''
      } ${PADDING_CLASSES[padding]} ${className}`}
    >
      {children}
    </div>
  );
}
