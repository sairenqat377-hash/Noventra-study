import React, { useEffect, useState } from 'react';
import { GameIconType } from '../types/game';

interface GameArtworkProps {
  iconType?: GameIconType;
  accentColor: string;
  title: string;
  variant?: 'favicon' | 'card';
  thumbnailUrl?: string;
}

export const GameArtwork: React.FC<GameArtworkProps> = ({
  accentColor,
  title,
  variant = 'card',
  thumbnailUrl,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [thumbnailUrl]);

  const hasValidImage = Boolean(thumbnailUrl) && !imgError;

  if (variant === 'favicon') {
    if (hasValidImage) {
      return (
        <img
          src={thumbnailUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-4 w-4 shrink-0 rounded-[4px] bg-white/10 object-cover"
        />
      );
    }

    return (
      <span
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] text-[10px] font-bold text-white"
        style={{ backgroundColor: accentColor || '#7C3AED' }}
        aria-hidden="true"
      >
        {title.charAt(0).toUpperCase()}
      </span>
    );
  }

  if (hasValidImage) {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#120A24]">
        <img
          src={thumbnailUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-35 blur-xl saturate-150"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/15"
          aria-hidden="true"
        />
        <img
          src={thumbnailUrl}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="relative z-10 max-h-[78%] max-w-[82%] rounded-xl object-contain shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover:scale-[1.05]"
        />
      </div>
    );
  }

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#160D2A] p-4 text-center"
      aria-hidden="true"
    >
      <div
        className="flex h-14 w-14 items-center justify-center rounded-2xl text-2xl font-bold text-white shadow-lg"
        style={{ backgroundColor: accentColor || '#7C3AED' }}
      >
        {title.charAt(0).toUpperCase()}
      </div>
      <span className="mt-2.5 max-w-full truncate text-xs font-semibold text-[#E9D5FF]">
        {title}
      </span>
    </div>
  );
};
