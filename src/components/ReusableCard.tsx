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
      className={`preps-surface-card ${
        interactive ? 'preps-surface-card-interactive hover:-translate-y-0.5' : ''
      } ${PADDING_CLASSES[padding]} ${className}`}
    >
      {children}
    </div>
  );
}
