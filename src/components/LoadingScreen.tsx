import React from 'react';
import { motion } from 'motion/react';
import { NoventraLogo } from './SectionLogos';

interface LoadingScreenProps {
  progress: number;
  statusLabel: string;
  onSkip: () => void;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  statusLabel,
  onSkip,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Loading Noventra"
      initial={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: 1.025,
        transition: { duration: 0.42, ease: [0.16, 1, 0.3, 1] },
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-hidden bg-[#FAF5FF] px-6 py-10 text-[#1E1033] select-none dark:bg-[#120B21] dark:text-[#F3E8FF]"
    >
      {/* Subtle architectural radial glow & fine grid */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute top-1/2 left-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-3xl dark:opacity-35"
          style={{
            background:
              'radial-gradient(circle, rgba(139,92,246,0.48) 0%, rgba(109,40,217,0.18) 45%, transparent 72%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.04] dark:opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage: 'radial-gradient(circle at center, black 25%, transparent 75%)',
            WebkitMaskImage: 'radial-gradient(circle at center, black 25%, transparent 75%)',
          }}
        />
      </div>

      {/* Top subtle spacer to keep center anchor balanced */}
      <div className="relative z-10 flex w-full max-w-4xl items-center justify-end">
        <button
          type="button"
          onClick={onSkip}
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#5B4B7A] transition-colors hover:bg-[#EDE9FE] hover:text-[#2E1065] focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:outline-none dark:text-[#C4B5FD] dark:hover:bg-[#23193D] dark:hover:text-white"
        >
          Skip
        </button>
      </div>

      {/* Central Focal Anchor */}
      <div className="relative z-10 flex flex-col items-center text-center">
        {/* Emblem + Precision Orbital Ring */}
        <motion.div
          initial={{ opacity: 0, scale: 0.86 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="relative mb-7 flex h-28 w-28 items-center justify-center"
        >
          {/* Rotating dashed/arc outer orbital ring */}
          <motion.svg
            viewBox="0 0 120 120"
            aria-hidden="true"
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 10, ease: 'linear' }}
            className="absolute inset-0 h-full w-full text-[#7C3AED]/45 dark:text-[#A855F7]/50"
          >
            <circle
              cx="60"
              cy="60"
              r="54"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeDasharray="28 14 8 14"
              strokeLinecap="round"
            />
          </motion.svg>

          {/* Counter-rotating inner subtle halo */}
          <motion.svg
            viewBox="0 0 120 120"
            aria-hidden="true"
            animate={{ rotate: -360 }}
            transition={{ repeat: Infinity, duration: 14, ease: 'linear' }}
            className="absolute inset-2 h-[96px] w-[96px] text-[#A855F7]/35 dark:text-[#C084FC]/40"
          >
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="48 40"
              strokeLinecap="round"
            />
          </motion.svg>

          {/* Main Emblem Badge */}
          <motion.div
            initial={{ y: 6 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex h-20 w-20 items-center justify-center rounded-[22px] border border-[#DDD6FE] bg-white p-2.5 shadow-[0_18px_42px_rgba(109,40,217,0.2)] dark:border-[#4C2E82] dark:bg-[#1E1433] dark:shadow-[0_18px_46px_rgba(0,0,0,0.55)]"
          >
            <NoventraLogo className="h-full w-full rounded-[15px]" />
          </motion.div>
        </motion.div>

        {/* Brand Wordmark */}
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="font-display text-4xl font-bold tracking-tight text-[#2E1065] sm:text-5xl dark:text-white"
        >
          Noventra
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="mt-2 text-sm text-[#5B4B7A] dark:text-[#C4B5FD]"
        >
          Unblocked browser, games, and apps in one workspace
        </motion.p>

        {/* Progress Bar & Real Loading Status */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="mt-9 w-72 sm:w-84"
        >
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clamped}
            className="h-1.5 w-full overflow-hidden rounded-full bg-[#E9D5FF] dark:bg-[#24183D]"
          >
            <div
              className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#7C3AED] via-[#9333EA] to-[#C084FC] transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${clamped / 100})` }}
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-4 text-xs text-[#5B4B7A] dark:text-[#C4B5FD]">
            <span className="truncate">{statusLabel}</span>
            <span className="shrink-0 font-mono font-medium text-[#4C1D95] tabular-nums dark:text-[#E9D5FF]">
              {clamped}%
            </span>
          </div>
        </motion.div>
      </div>

      {/* Quiet Footer Attribution */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.45, delay: 0.28 }}
        className="relative z-10 text-xs text-[#6B5B8A] dark:text-[#A78BFA]"
      >
        Made by Mohamad(XR7X)
      </motion.div>
    </motion.div>
  );
};
