import { useState } from 'react';
import { BRAND_CONFIG } from '../assets/brand';

interface BrandLogoProps {
  variant?: 'navbar' | 'hero' | 'footer';
  className?: string;
}

export function BrandLogo({ variant = 'navbar', className = '' }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (variant === 'hero') {
    return (
      <div
        className={`inline-flex flex-col items-center justify-center gap-3 rounded-2xl bg-white dark:bg-[#111A2E] p-6 sm:p-8 border border-slate-200/90 dark:border-slate-700/80 shadow-md ${className}`}
      >
        {!imgFailed ? (
          <img
            src={BRAND_CONFIG.logoPath}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-36 h-36 sm:w-44 sm:h-44 object-contain select-none drop-shadow-sm"
          />
        ) : (
          <span className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
            SKM
          </span>
        )}
        <div className="text-center">
          <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            <span className="text-[#0F172A] dark:text-white">{BRAND_CONFIG.wordmarkPrefix}</span>
            <span className="text-[#F97316]">{BRAND_CONFIG.wordmarkAccent}</span>
            <span className="text-[#0F172A] dark:text-white">{BRAND_CONFIG.wordmarkSuffix}</span>
          </span>
          <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
            JEE · NEET · CBSE &amp; Bihar Board (BSEB)
          </p>
        </div>
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className={`inline-flex items-center gap-3 ${className}`}>
        <div className="h-11 w-11 rounded-xl bg-white border border-slate-200 dark:border-slate-700 p-1 flex items-center justify-center shrink-0">
          {!imgFailed ? (
            <img
              src={BRAND_CONFIG.logoPath}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="font-display font-bold text-sm text-[#0F172A]">SKM</span>
          )}
        </div>
        <div className="leading-tight">
          <span className="block font-display text-xl font-extrabold tracking-tight whitespace-nowrap">
            <span className="text-[#0F172A] dark:text-white">{BRAND_CONFIG.wordmarkPrefix}</span>
            <span className="text-[#F97316]">{BRAND_CONFIG.wordmarkAccent}</span>
            <span className="text-[#0F172A] dark:text-white">{BRAND_CONFIG.wordmarkSuffix}</span>
          </span>
          <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
            100% Free Study Ecosystem
          </span>
        </div>
      </div>
    );
  }

  // Navbar primary variant — single authoritative alt="Prepskm"
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <span
        className="h-9 w-9 bg-white p-1 flex items-center justify-center shrink-0"
        style={{
          border: 'var(--border-width) solid var(--border-color)',
          borderRadius: 'var(--radius-btn)',
        }}
      >
        {!imgFailed ? (
          <img
            src={BRAND_CONFIG.logoPath}
            alt="Prepskm"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <span className="font-display font-bold text-xs text-[#0F172A]">SKM</span>
        )}
      </span>
      <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight leading-none">
        <span className="preps-text-primary">{BRAND_CONFIG.wordmarkPrefix}</span>
        <span style={{ color: 'var(--accent-primary)' }}>{BRAND_CONFIG.wordmarkAccent}</span>
        <span className="preps-text-primary">{BRAND_CONFIG.wordmarkSuffix}</span>
      </span>
    </span>
  );
}
