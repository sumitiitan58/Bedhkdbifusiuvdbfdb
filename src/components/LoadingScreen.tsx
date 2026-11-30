import { BrandLogo } from './BrandLogo';

interface LoadingScreenProps {
  message?: string;
  fullScreen?: boolean;
}

export function LoadingScreen({
  message = 'Loading PREPSKM.IN workspace...',
  fullScreen = false,
}: LoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full px-4 sm:px-6 lg:px-8 py-8 ${
        fullScreen
          ? 'min-h-screen bg-[#060A14] flex flex-col justify-start'
          : 'min-h-[60vh] bg-[#060A14]'
      }`}
    >
      <div className="max-w-6xl mx-auto w-full space-y-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <BrandLogo variant="navbar" />
          <div className="flex items-center gap-2.5 text-xs font-medium text-slate-400">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-full border-2 border-slate-700 border-t-[#00D4FF] animate-spin"
            />
            <span>{message}</span>
          </div>
        </div>

        {/* Route-level lightweight skeleton blocks */}
        <div className="space-y-3 animate-pulse">
          <div className="h-4 w-36 rounded-md bg-slate-800/80" />
          <div className="h-8 w-2/3 max-w-md rounded-lg bg-slate-800/90" />
          <div className="h-4 w-1/2 max-w-sm rounded-md bg-slate-800/60" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse pt-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-slate-800/80 bg-[#0B1120]/80 p-5 space-y-3"
            >
              <div className="h-4 w-24 rounded bg-slate-800" />
              <div className="h-6 w-3/4 rounded bg-slate-800/90" />
              <div className="h-3 w-full rounded bg-slate-800/60" />
              <div className="h-3 w-5/6 rounded bg-slate-800/60" />
              <div className="pt-2 flex gap-2">
                <div className="h-8 w-24 rounded-xl bg-slate-800" />
                <div className="h-8 w-20 rounded-xl bg-slate-800/70" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
