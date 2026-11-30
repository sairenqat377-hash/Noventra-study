import React from 'react';
import { NavSection, SearchEngine } from '../types/game';

export const NoventraLogo: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="noventraGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#C084FC" />
        <stop offset="55%" stopColor="#7C3AED" />
        <stop offset="100%" stopColor="#4C1D95" />
      </linearGradient>
    </defs>
    <rect width="36" height="36" rx="10" fill="url(#noventraGrad)" />
    <path
      d="M10 25V11h3.4l9.2 10.6V11H26v14h-3.4l-9.2-10.6V25H10z"
      fill="#FFFFFF"
    />
  </svg>
);

export const SectionLogo: React.FC<{ section: Exclude<NavSection, 'Home'>; className?: string }> = ({
  section,
  className = 'h-5 w-5',
}) => {
  switch (section) {
    case 'Games':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="2" y="6" width="20" height="12" rx="6" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8 10v4M6 12h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="15.5" cy="11" r="1.1" fill="currentColor" />
          <circle cx="17.5" cy="13" r="1.1" fill="currentColor" />
        </svg>
      );
    case 'Movies':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="3" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 9.5h18M7.5 5l2 4.5M13.5 5l2 4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <polygon points="10.5,12 15,14.5 10.5,17" fill="currentColor" />
        </svg>
      );
    case 'Apps':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.8" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="3.5" fill="currentColor" />
        </svg>
      );
    case 'Anime':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 2.5l2.4 5.7 6.1.6-4.6 4.1 1.4 6-5.3-3.1-5.3 3.1 1.4-6-4.6-4.1 6.1-.6L12 2.5z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="11.5" r="2.2" fill="currentColor" />
        </svg>
      );
    case 'AI':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.8" />
          <path d="M9 2.5v3M15 2.5v3M9 18.5v3M15 18.5v3M2.5 9h3M2.5 15h3M18.5 9h3M18.5 15h3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2.3" fill="currentColor" />
        </svg>
      );
  }
};

export const SearchEngineLogo: React.FC<{ engine: SearchEngine; className?: string }> = ({
  engine,
  className = 'h-4 w-4',
}) => {
  if (engine === 'google') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          fill="#4285F4"
          d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-1 2.3-2 3v2.5h3.3c1.9-1.8 3-4.4 3-7.3z"
        />
        <path
          fill="#34A853"
          d="M12 22c2.7 0 5-.9 6.7-2.5l-3.3-2.5c-.9.6-2.1 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3v2.6C4.7 19.8 8.1 22 12 22z"
        />
        <path
          fill="#FBBC05"
          d="M6.4 13.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.5H3C2.4 8.8 2 10.4 2 12s.4 3.2 1 4.5l3.4-2.6z"
        />
        <path
          fill="#EA4335"
          d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 3 14.7 2 12 2 8.1 2 4.7 4.2 3 7.5l3.4 2.6C7.2 7.8 9.4 6 12 6z"
        />
      </svg>
    );
  }

  // DuckDuckGo logo
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#DE5833" />
      <circle cx="12" cy="12" r="7.5" fill="#FFFFFF" />
      <circle cx="10.2" cy="10.5" r="1.2" fill="#1E293B" />
      <circle cx="14.2" cy="10.5" r="1.2" fill="#1E293B" />
      <path d="M9.5 13.5c1.5-.8 4.8-.6 6.2.4-.7 1.2-2.6 1.8-4.5 1.4-1-.2-1.7-.9-1.7-1.8z" fill="#F59E0B" />
    </svg>
  );
};
