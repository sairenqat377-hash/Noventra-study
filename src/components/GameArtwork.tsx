import React from 'react';
import { GameIconType } from '../types/game';

interface GameArtworkProps {
  iconType?: GameIconType;
  accentColor: string;
  title: string;
  variant?: 'favicon' | 'card';
  thumbnailUrl?: string;
}

export const GameArtwork: React.FC<GameArtworkProps> = ({
  iconType = 'custom',
  accentColor,
  title,
  variant = 'card',
  thumbnailUrl,
}) => {
  if (variant === 'favicon') {
    const labelMap: Record<string, string> = {
      '2048': '2',
      dino: 'D',
      snake: 'S',
      flappy: 'F',
      blocks: 'B',
      minesweeper: 'M',
      bricks: 'R',
      space: '★',
      'movie-vault': '▶',
      'movie-trivia': '🎬',
      'app-calc': '=',
      'app-notes': '✎',
      'app-timer': '◷',
      'app-synth': '♪',
      'anime-list': '✦',
      'anime-quiz': '?',
      'anime-sketch': '✒',
      'ai-prompt': '⌘',
      'ai-bot': '◈',
      'ai-grid': '❖',
      'ai-chatgpt': '✦',
      'ai-gemini': '✧',
      'ai-claude': '✴',
      cookie: '🍪',
      'snow-rider': '❄️',
      'nitro-car': '🏎️',
      'gta-5': 'V',
      worldguessr: '🌍',
      granny: '👁️',
      minecraft: '⛏️',
      eaglercraft: '🟩',
      roblox: '⬜',
      'smash-karts': '🏎️',
      krunker: '🎯',
      'shell-shockers': '🥚',
      'paper-io': '🟦',
      'hole-io': '🕳️',
      alchemy: '⚗️',
      sandspiel: '⏳',
    };
    return (
      <span
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] text-[10px] font-bold text-white"
        style={{ backgroundColor: accentColor || '#7C3AED' }}
        aria-hidden="true"
      >
        {labelMap[iconType] || title.charAt(0).toUpperCase()}
      </span>
    );
  }

  if (thumbnailUrl) {
    return (
      <img
        src={thumbnailUrl}
        alt={title}
        className="h-full w-full object-cover"
      />
    );
  }

  switch (iconType) {
    case 'dino':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1B1330" />
          <rect x="44" y="34" width="42" height="10" rx="5" fill="#2E204D" />
          <rect x="210" y="26" width="54" height="12" rx="6" fill="#2E204D" />
          <line x1="0" y1="142" x2="320" y2="142" stroke="#7C3AED" strokeWidth="2.5" />
          <g fill="#E9D5FF">
            <rect x="74" y="84" width="28" height="22" rx="2" />
            <rect x="64" y="100" width="24" height="24" rx="2" />
            <rect x="54" y="106" width="12" height="12" />
            <rect x="68" y="124" width="6" height="18" />
            <rect x="80" y="124" width="6" height="12" />
            <rect x="86" y="89" width="5" height="5" fill="#1B1330" />
          </g>
          <g fill="#A855F7">
            <rect x="224" y="96" width="10" height="46" rx="2" />
            <rect x="214" y="108" width="10" height="6" rx="2" />
            <rect x="214" y="100" width="6" height="14" rx="2" />
            <rect x="234" y="114" width="10" height="6" rx="2" />
            <rect x="238" y="104" width="6" height="16" rx="2" />
          </g>
        </svg>
      );

    case '2048':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1E1433" />
          <rect x="92" y="18" width="136" height="144" rx="10" fill="#2D1F4E" />
          <rect x="102" y="28" width="54" height="58" rx="6" fill="#DDD6FE" />
          <rect x="164" y="28" width="54" height="58" rx="6" fill="#A78BFA" />
          <rect x="102" y="94" width="54" height="58" rx="6" fill="#8B5CF6" />
          <rect x="164" y="94" width="54" height="58" rx="6" fill="#C026D3" />
          <text x="129" y="64" textAnchor="middle" fill="#2E1065" fontSize="20" fontWeight="800">2</text>
          <text x="191" y="64" textAnchor="middle" fill="#FFFFFF" fontSize="20" fontWeight="800">8</text>
          <text x="129" y="130" textAnchor="middle" fill="#FFFFFF" fontSize="18" fontWeight="800">16</text>
          <text x="191" y="129" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800">2048</text>
        </svg>
      );

    case 'snake':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#140D24" />
          <rect x="68" y="102" width="24" height="24" rx="4" fill="#10B981" />
          <rect x="94" y="102" width="24" height="24" rx="4" fill="#10B981" />
          <rect x="120" y="102" width="24" height="24" rx="4" fill="#10B981" />
          <rect x="120" y="76" width="24" height="24" rx="4" fill="#10B981" />
          <rect x="146" y="76" width="24" height="24" rx="4" fill="#34D399" />
          <circle cx="163" cy="84" r="2.5" fill="#0F172A" />
          <circle cx="163" cy="92" r="2.5" fill="#0F172A" />
          <circle cx="232" cy="88" r="12" fill="#F43F5E" />
        </svg>
      );

    case 'flappy':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#22153D" />
          <rect x="0" y="148" width="320" height="32" fill="#4C1D95" />
          <rect x="0" y="148" width="320" height="7" fill="#A855F7" />
          <rect x="198" y="0" width="36" height="58" fill="#7C3AED" />
          <rect x="193" y="48" width="46" height="12" rx="2" fill="#9333EA" />
          <rect x="198" y="114" width="36" height="34" fill="#7C3AED" />
          <rect x="193" y="114" width="46" height="12" rx="2" fill="#9333EA" />
          <circle cx="112" cy="86" r="16" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" />
          <circle cx="118" cy="81" r="5" fill="#FFFFFF" />
          <circle cx="120" cy="81" r="2.2" fill="#1E293B" />
          <rect x="124" y="85" width="11" height="6" rx="2" fill="#EA580C" />
        </svg>
      );

    case 'blocks':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#120B21" />
          <g stroke="#1E1433" strokeWidth="1">
            <rect x="96" y="128" width="24" height="24" fill="#6366F1" />
            <rect x="120" y="128" width="24" height="24" fill="#6366F1" />
            <rect x="144" y="128" width="24" height="24" fill="#6366F1" />
            <rect x="144" y="104" width="24" height="24" fill="#6366F1" />
            <rect x="168" y="128" width="24" height="24" fill="#EC4899" />
            <rect x="192" y="128" width="24" height="24" fill="#EC4899" />
            <rect x="168" y="104" width="24" height="24" fill="#EC4899" />
            <rect x="132" y="38" width="24" height="24" fill="#A855F7" />
            <rect x="156" y="38" width="24" height="24" fill="#A855F7" />
            <rect x="180" y="38" width="24" height="24" fill="#A855F7" />
            <rect x="156" y="62" width="24" height="24" fill="#A855F7" />
          </g>
        </svg>
      );

    case 'minesweeper':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1A112D" />
          <g transform="translate(88, 22)">
            <rect x="0" y="0" width="32" height="32" rx="4" fill="#2A1C47" />
            <rect x="36" y="0" width="32" height="32" rx="4" fill="#2A1C47" />
            <rect x="72" y="0" width="32" height="32" rx="4" fill="#4C1D95" />
            <rect x="108" y="0" width="32" height="32" rx="4" fill="#3B2663" />
            <rect x="0" y="36" width="32" height="32" rx="4" fill="#2A1C47" />
            <rect x="36" y="36" width="32" height="32" rx="4" fill="#2A1C47" />
            <rect x="72" y="36" width="32" height="32" rx="4" fill="#2A1C47" />
            <rect x="108" y="36" width="32" height="32" rx="4" fill="#3B2663" />
            <rect x="0" y="72" width="32" height="32" rx="4" fill="#2A1C47" />
            <rect x="36" y="72" width="32" height="32" rx="4" fill="#7F1D1D" />
            <rect x="72" y="72" width="32" height="32" rx="4" fill="#3B2663" />
            <rect x="108" y="72" width="32" height="32" rx="4" fill="#3B2663" />
            <text x="16" y="22" textAnchor="middle" fill="#60A5FA" fontSize="16" fontWeight="700">1</text>
            <text x="52" y="22" textAnchor="middle" fill="#34D399" fontSize="16" fontWeight="700">2</text>
            <text x="88" y="22" textAnchor="middle" fill="#FBBF24" fontSize="16" fontWeight="700">⚑</text>
            <text x="52" y="58" textAnchor="middle" fill="#F472B6" fontSize="16" fontWeight="700">3</text>
            <text x="88" y="58" textAnchor="middle" fill="#60A5FA" fontSize="16" fontWeight="700">1</text>
            <circle cx="52" cy="88" r="8" fill="#F87171" />
          </g>
        </svg>
      );

    case 'bricks':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#120B21" />
          <rect x="34" y="26" width="58" height="16" rx="3" fill="#EC4899" />
          <rect x="98" y="26" width="58" height="16" rx="3" fill="#EC4899" />
          <rect x="162" y="26" width="58" height="16" rx="3" fill="#EC4899" />
          <rect x="226" y="26" width="58" height="16" rx="3" fill="#EC4899" />
          <rect x="34" y="48" width="58" height="16" rx="3" fill="#A855F7" />
          <rect x="98" y="48" width="58" height="16" rx="3" fill="#A855F7" />
          <rect x="226" y="48" width="58" height="16" rx="3" fill="#A855F7" />
          <rect x="34" y="70" width="58" height="16" rx="3" fill="#6366F1" />
          <rect x="162" y="70" width="58" height="16" rx="3" fill="#6366F1" />
          <rect x="226" y="70" width="58" height="16" rx="3" fill="#6366F1" />
          <circle cx="164" cy="108" r="8" fill="#E9D5FF" />
          <rect x="116" y="146" width="88" height="10" rx="5" fill="#F8FAFC" />
        </svg>
      );

    case 'space':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#0B0617" />
          <circle cx="48" cy="36" r="1.5" fill="#C4B5FD" />
          <circle cx="272" cy="48" r="1.5" fill="#C4B5FD" />
          <circle cx="194" cy="24" r="1.5" fill="#C4B5FD" />
          <rect x="78" y="38" width="28" height="16" rx="3" fill="#EC4899" />
          <rect x="146" y="38" width="28" height="16" rx="3" fill="#EC4899" />
          <rect x="214" y="38" width="28" height="16" rx="3" fill="#EC4899" />
          <rect x="112" y="66" width="28" height="16" rx="3" fill="#A855F7" />
          <rect x="180" y="66" width="28" height="16" rx="3" fill="#A855F7" />
          <rect x="158" y="96" width="4" height="16" rx="2" fill="#38BDF8" />
          <polygon points="160,124 180,152 140,152" fill="#F3E8FF" />
        </svg>
      );

    case 'movie-vault':
    case 'movie-trivia':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#170E2B" />
          <rect x="52" y="34" width="216" height="112" rx="12" fill="#261745" stroke="#7C3AED" strokeWidth="2" />
          <rect x="52" y="34" width="216" height="24" rx="6" fill="#4C1D95" />
          <circle cx="160" cy="102" r="24" fill="#9333EA" />
          <polygon points="153,90 175,102 153,114" fill="#FFFFFF" />
        </svg>
      );

    case 'app-calc':
    case 'app-notes':
    case 'app-timer':
    case 'app-synth':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#150E26" />
          <rect x="92" y="28" width="60" height="56" rx="12" fill="#7C3AED" />
          <rect x="168" y="28" width="60" height="56" rx="12" fill="#2D1F4E" stroke="#8B5CF6" strokeWidth="2" />
          <rect x="92" y="96" width="60" height="56" rx="12" fill="#2D1F4E" stroke="#8B5CF6" strokeWidth="2" />
          <rect x="168" y="96" width="60" height="56" rx="12" fill="#C026D3" />
        </svg>
      );

    case 'anime-list':
    case 'anime-quiz':
    case 'anime-sketch':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1B0E2E" />
          <circle cx="160" cy="90" r="56" fill="#DB2777" fillOpacity="0.2" />
          <path
            d="M160 36l14 34 36 4-27 24 8 36-31-18-31 18 8-36-27-24 36-4z"
            fill="#A855F7"
            stroke="#F472B6"
            strokeWidth="2.5"
          />
          <circle cx="160" cy="92" r="12" fill="#FFFFFF" />
        </svg>
      );

    case 'ai-prompt':
    case 'ai-bot':
    case 'ai-grid':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#120B24" />
          <rect x="116" y="46" width="88" height="88" rx="18" fill="#261745" stroke="#A855F7" strokeWidth="2.5" />
          <line x1="138" y1="30" x2="138" y2="46" stroke="#7C3AED" strokeWidth="4" strokeLinecap="round" />
          <line x1="182" y1="30" x2="182" y2="46" stroke="#7C3AED" strokeWidth="4" strokeLinecap="round" />
          <line x1="138" y1="134" x2="138" y2="150" stroke="#7C3AED" strokeWidth="4" strokeLinecap="round" />
          <line x1="182" y1="134" x2="182" y2="150" stroke="#7C3AED" strokeWidth="4" strokeLinecap="round" />
          <circle cx="160" cy="90" r="18" fill="#8B5CF6" />
          <circle cx="160" cy="90" r="7" fill="#FFFFFF" />
        </svg>
      );

    case 'ai-chatgpt':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="chatgptBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#06281E" />
              <stop offset="100%" stopColor="#0F3D30" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#chatgptBg)" />
          <circle cx="160" cy="90" r="56" fill="#10A37F" fillOpacity="0.2" />
          <g transform="translate(160, 90)" fill="none" stroke="#34D399" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="0" cy="0" r="12" />
            <ellipse cx="0" cy="-22" rx="16" ry="22" transform="rotate(0)" />
            <ellipse cx="0" cy="-22" rx="16" ry="22" transform="rotate(60)" />
            <ellipse cx="0" cy="-22" rx="16" ry="22" transform="rotate(120)" />
            <ellipse cx="0" cy="-22" rx="16" ry="22" transform="rotate(180)" />
            <ellipse cx="0" cy="-22" rx="16" ry="22" transform="rotate(240)" />
            <ellipse cx="0" cy="-22" rx="16" ry="22" transform="rotate(300)" />
          </g>
        </svg>
      );

    case 'ai-gemini':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="geminiBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E1B4B" />
            </linearGradient>
            <linearGradient id="geminiStar" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="55%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#C084FC" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#geminiBg)" />
          <circle cx="160" cy="90" r="58" fill="#60A5FA" fillOpacity="0.14" />
          <path
            d="M160 32 C164 68 182 86 218 90 C182 94 164 112 160 148 C156 112 138 94 102 90 C138 86 156 68 160 32 Z"
            fill="url(#geminiStar)"
          />
        </svg>
      );

    case 'ai-claude':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="claudeBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#261611" />
              <stop offset="100%" stopColor="#1E1433" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#claudeBg)" />
          <circle cx="160" cy="90" r="56" fill="#D97757" fillOpacity="0.18" />
          <g transform="translate(160, 90)" stroke="#F59E0B" strokeWidth="7" strokeLinecap="round">
            <line x1="0" y1="-40" x2="0" y2="40" stroke="#D97757" />
            <line x1="-40" y1="0" x2="40" y2="0" stroke="#D97757" />
            <line x1="-29" y1="-29" x2="29" y2="29" stroke="#EA580C" />
            <line x1="29" y1="-29" x2="-29" y2="29" stroke="#EA580C" />
            <circle cx="0" cy="0" r="10" fill="#FDE68A" stroke="none" />
          </g>
        </svg>
      );

    case 'cookie':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1B112B" />
          <circle cx="160" cy="90" r="62" fill="#7C3AED" fillOpacity="0.22" />
          <circle cx="160" cy="90" r="46" fill="#D97706" stroke="#92400E" strokeWidth="4" />
          <circle cx="143" cy="74" r="6" fill="#451A03" />
          <circle cx="176" cy="70" r="5" fill="#451A03" />
          <circle cx="160" cy="94" r="6.5" fill="#451A03" />
          <circle cx="137" cy="103" r="5" fill="#451A03" />
          <circle cx="180" cy="104" r="6" fill="#451A03" />
          <circle cx="159" cy="118" r="4.5" fill="#451A03" />
        </svg>
      );

    case 'snow-rider':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="snowSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E1B4B" />
              <stop offset="100%" stopColor="#0C4A6E" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#snowSky)" />
          <circle cx="258" cy="36" r="14" fill="#E0F2FE" fillOpacity="0.9" />
          <polygon points="0,145 78,66 154,145" fill="#1E3A8A" />
          <polygon points="78,66 102,92 86,88 76,97 64,87 54,92" fill="#E0F2FE" />
          <polygon points="104,148 198,52 292,148" fill="#1D4ED8" />
          <polygon points="198,52 228,84 208,79 197,91 182,78 168,84" fill="#F8FAFC" />
          <path d="M0 132 Q160 112 320 142 L320 180 L0 180 Z" fill="#E0F2FE" />
          <path d="M98 158 Q160 138 228 154" fill="none" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
          <g transform="translate(132, 114)">
            <path d="M6 26 L50 26 Q58 26 60 19" fill="none" stroke="#DC2626" strokeWidth="4.5" strokeLinecap="round" />
            <rect x="8" y="16" width="40" height="7" rx="3" fill="#EF4444" />
            <rect x="14" y="22" width="4" height="4" fill="#991B1B" />
            <rect x="38" y="22" width="4" height="4" fill="#991B1B" />
          </g>
          <circle cx="46" cy="40" r="2" fill="#FFFFFF" />
          <circle cx="118" cy="28" r="2.2" fill="#FFFFFF" />
          <circle cx="212" cy="34" r="1.8" fill="#FFFFFF" />
          <circle cx="288" cy="72" r="2" fill="#FFFFFF" />
        </svg>
      );

    case 'nitro-car':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="nitroRoad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1A0B2E" />
              <stop offset="100%" stopColor="#2E1065" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#nitroRoad)" />
          <line x1="20" y1="54" x2="120" y2="54" stroke="#A855F7" strokeWidth="2.5" strokeOpacity="0.45" strokeLinecap="round" />
          <line x1="200" y1="42" x2="295" y2="42" stroke="#38BDF8" strokeWidth="2.5" strokeOpacity="0.45" strokeLinecap="round" />
          <rect x="0" y="132" width="320" height="48" fill="#120821" />
          <line x1="16" y1="154" x2="72" y2="154" stroke="#F97316" strokeWidth="4" strokeDasharray="18 14" strokeLinecap="round" />
          <line x1="100" y1="154" x2="304" y2="154" stroke="#F97316" strokeWidth="4" strokeDasharray="18 14" strokeLinecap="round" />
          <polygon points="48,108 92,98 92,118" fill="#38BDF8" fillOpacity="0.9" />
          <polygon points="62,108 94,102 94,114" fill="#F97316" />
          <path d="M90 116 L98 94 L144 82 L192 84 L232 98 L242 116 Z" fill="#F97316" />
          <path d="M132 86 L148 76 L186 77 L202 92 L130 92 Z" fill="#E0F2FE" />
          <rect x="86" y="84" width="14" height="6" rx="2" fill="#DC2626" />
          <line x1="94" y1="88" x2="94" y2="100" stroke="#7C2D12" strokeWidth="4" />
          <circle cx="126" cy="120" r="14" fill="#0F172A" stroke="#C4B5FD" strokeWidth="3" />
          <circle cx="126" cy="120" r="5" fill="#F97316" />
          <circle cx="212" cy="120" r="14" fill="#0F172A" stroke="#C4B5FD" strokeWidth="3" />
          <circle cx="212" cy="120" r="5" fill="#F97316" />
        </svg>
      );

    case 'gta-5':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="gtaSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2E1065" />
              <stop offset="58%" stopColor="#9333EA" />
              <stop offset="100%" stopColor="#F97316" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#gtaSky)" />
          <circle cx="242" cy="72" r="28" fill="#FDE047" fillOpacity="0.85" />
          <rect x="0" y="132" width="320" height="48" fill="#130C21" />
          <path d="M44 134 L48 82" stroke="#130C21" strokeWidth="4" />
          <path d="M48 82 Q30 74 22 86 M48 82 Q36 66 26 70 M48 82 Q64 70 72 82 M48 82 Q62 84 68 96" fill="none" stroke="#130C21" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M276 134 L272 90" stroke="#130C21" strokeWidth="3.5" />
          <path d="M272 90 Q256 84 250 94 M272 90 Q288 82 294 94" fill="none" stroke="#130C21" strokeWidth="3" strokeLinecap="round" />
          <rect x="116" y="42" width="88" height="88" rx="16" fill="#0F172A" fillOpacity="0.85" stroke="#22C55E" strokeWidth="3.5" />
          <text x="160" y="106" textAnchor="middle" fill="#4ADE80" fontSize="62" fontWeight="900" fontFamily="system-ui, sans-serif">V</text>
        </svg>
      );

    case 'worldguessr':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="worldBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#172554" />
              <stop offset="100%" stopColor="#3B0764" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#worldBg)" />
          <circle cx="160" cy="96" r="56" fill="#1D4ED8" stroke="#60A5FA" strokeWidth="3" />
          <ellipse cx="160" cy="96" rx="28" ry="56" fill="none" stroke="#93C5FD" strokeWidth="2" strokeOpacity="0.6" />
          <line x1="104" y1="96" x2="216" y2="96" stroke="#93C5FD" strokeWidth="2" strokeOpacity="0.6" />
          <path d="M126 70 Q144 64 152 80 Q140 94 128 88 Z" fill="#22C55E" />
          <path d="M168 78 Q192 72 198 92 Q186 112 172 104 Q164 92 168 78 Z" fill="#22C55E" />
          <path d="M140 112 Q154 108 162 126 Q146 134 136 122 Z" fill="#22C55E" />
          <path
            d="M160 22 C146 22 136 33 136 46 C136 63 160 84 160 84 C160 84 184 63 184 46 C184 33 174 22 160 22 Z"
            fill="#F43F5E"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <circle cx="160" cy="46" r="8" fill="#FFFFFF" />
        </svg>
      );

    case 'minecraft':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1E293B" />
          <rect x="0" y="136" width="320" height="44" fill="#3F2A1D" />
          <rect x="0" y="122" width="320" height="16" fill="#22C55E" />
          <g transform="translate(116, 36)">
            <rect x="0" y="0" width="88" height="88" rx="6" fill="#22C55E" />
            <rect x="0" y="34" width="88" height="54" fill="#78350F" />
            <rect x="0" y="28" width="22" height="14" fill="#22C55E" />
            <rect x="44" y="28" width="22" height="18" fill="#22C55E" />
            <rect x="18" y="42" width="16" height="16" fill="#4ADE80" fillOpacity="0.2" />
            <rect x="54" y="54" width="18" height="14" fill="#451A03" fillOpacity="0.45" />
          </g>
        </svg>
      );

    case 'eaglercraft':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="eaglerSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E1B4B" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#eaglerSky)" />
          <rect x="0" y="138" width="320" height="42" fill="#3F2A1D" />
          <rect x="0" y="126" width="320" height="14" fill="#16A34A" />
          <g transform="translate(88, 28)">
            <polygon points="72,6 124,32 72,58 20,32" fill="#4ADE80" />
            <polygon points="20,32 72,58 72,108 20,82" fill="#78350F" />
            <polygon points="124,32 72,58 72,108 124,82" fill="#5C280B" />
            <polygon points="20,32 72,58 72,72 56,64 46,72 34,58 20,48" fill="#22C55E" />
            <polygon points="124,32 72,58 72,72 88,62 102,70 112,54 124,48" fill="#16A34A" />
          </g>
          <rect x="202" y="18" width="96" height="32" rx="8" fill="#14532D" stroke="#4ADE80" strokeWidth="2" />
          <text x="250" y="39" textAnchor="middle" fill="#ECFDF5" fontSize="16" fontWeight="800" fontFamily="system-ui, sans-serif">
            26.2
          </text>
        </svg>
      );

    case 'roblox':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="robloxBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E1B4B" />
            </linearGradient>
            <linearGradient id="robloxTile" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#robloxBg)" />
          <circle cx="160" cy="90" r="64" fill="#3B82F6" fillOpacity="0.18" />
          <g transform="translate(160, 90) rotate(-14)">
            <rect x="-46" y="-46" width="92" height="92" rx="14" fill="url(#robloxTile)" stroke="#60A5FA" strokeWidth="2.5" />
            <rect x="-13" y="-13" width="26" height="26" rx="4" fill="#0F172A" />
          </g>
        </svg>
      );

    case 'smash-karts':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1E1033" />
          <circle cx="160" cy="90" r="64" fill="#EF4444" fillOpacity="0.18" />
          <rect x="86" y="88" width="148" height="42" rx="14" fill="#EF4444" />
          <rect x="122" y="64" width="66" height="30" rx="8" fill="#FACC15" />
          <circle cx="116" cy="130" r="16" fill="#0F172A" stroke="#E2E8F0" strokeWidth="3" />
          <circle cx="204" cy="130" r="16" fill="#0F172A" stroke="#E2E8F0" strokeWidth="3" />
          <polygon points="246,84 268,72 258,92 276,96 248,108" fill="#FDE047" />
        </svg>
      );

    case 'krunker':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#18122B" />
          <circle cx="160" cy="90" r="46" fill="none" stroke="#F59E0B" strokeWidth="4" />
          <circle cx="160" cy="90" r="8" fill="#EF4444" />
          <line x1="160" y1="30" x2="160" y2="60" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
          <line x1="160" y1="120" x2="160" y2="150" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
          <line x1="100" y1="90" x2="130" y2="90" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
          <line x1="190" y1="90" x2="220" y2="90" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );

    case 'shell-shockers':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1C1433" />
          <ellipse cx="160" cy="96" rx="38" ry="50" fill="#FEF9C3" stroke="#EAB308" strokeWidth="3" />
          <path d="M132 88 L148 94 L162 84 L176 95 L189 87" fill="none" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
          <rect x="140" y="64" width="16" height="8" rx="3" fill="#0F172A" />
          <rect x="164" y="64" width="16" height="8" rx="3" fill="#0F172A" />
        </svg>
      );

    case 'paper-io':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#0F172A" />
          <path d="M40 130 L130 130 L130 62 L210 62 L210 112" fill="none" stroke="#22D3EE" strokeWidth="14" strokeLinejoin="round" />
          <rect x="188" y="90" width="44" height="44" rx="6" fill="#06B6D4" stroke="#FFFFFF" strokeWidth="3" />
          <rect x="52" y="34" width="60" height="44" rx="6" fill="#EC4899" fillOpacity="0.8" />
        </svg>
      );

    case 'hole-io':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1E1B4B" />
          <ellipse cx="160" cy="108" rx="74" ry="34" fill="#8B5CF6" fillOpacity="0.35" />
          <ellipse cx="160" cy="108" rx="56" ry="24" fill="#090514" stroke="#A855F7" strokeWidth="4" />
          <rect x="142" y="48" width="24" height="42" rx="3" fill="#CBD5E1" transform="rotate(14 154 69)" />
          <rect x="172" y="64" width="18" height="28" rx="3" fill="#94A3B8" transform="rotate(-12 181 78)" />
        </svg>
      );

    case 'alchemy':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1A0F2E" />
          <path d="M144 36 H176 V64 L206 126 C210 135 204 146 194 146 H126 C116 146 110 135 114 126 L144 64 Z" fill="#2E1065" stroke="#C084FC" strokeWidth="3.5" />
          <path d="M126 112 H194 L202 130 C205 136 200 142 193 142 H127 C120 142 115 136 118 130 Z" fill="#A855F7" />
          <circle cx="152" cy="126" r="5" fill="#FDE047" />
          <circle cx="170" cy="118" r="4" fill="#38BDF8" />
          <circle cx="160" cy="50" r="4" fill="#E9D5FF" />
        </svg>
      );

    case 'sandspiel':
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#120B21" />
          <path d="M40 156 Q108 110 164 134 T280 120 L280 180 L40 180 Z" fill="#F59E0B" />
          <path d="M0 144 Q82 126 150 152 T320 148 L320 180 L0 180 Z" fill="#F97316" fillOpacity="0.85" />
          <circle cx="96" cy="64" r="20" fill="#38BDF8" fillOpacity="0.7" />
          <circle cx="212" cy="52" r="14" fill="#EF4444" fillOpacity="0.8" />
          <circle cx="154" cy="84" r="10" fill="#22C55E" fillOpacity="0.85" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden="true">
          <rect width="320" height="180" fill="#1B1330" />
          <circle cx="160" cy="90" r="38" fill={accentColor || '#7C3AED'} opacity="0.24" />
          <circle cx="160" cy="90" r="24" fill={accentColor || '#7C3AED'} />
          <polygon points="154,79 173,90 154,101" fill="#FFFFFF" />
        </svg>
      );
  }
};
