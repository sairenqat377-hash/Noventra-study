export type NavSection = 'Home' | 'Games' | 'Movies' | 'Apps' | 'Anime' | 'AI';

export type SearchEngine = 'google' | 'duckduckgo';

export type GameIconType =
  | 'dino'
  | '2048'
  | 'snake'
  | 'flappy'
  | 'blocks'
  | 'minesweeper'
  | 'bricks'
  | 'space'
  | 'movie-vault'
  | 'movie-trivia'
  | 'app-calc'
  | 'app-notes'
  | 'app-timer'
  | 'app-synth'
  | 'anime-list'
  | 'anime-quiz'
  | 'anime-sketch'
  | 'ai-prompt'
  | 'ai-bot'
  | 'ai-grid'
  | 'ai-chatgpt'
  | 'ai-gemini'
  | 'ai-claude'
  | 'cookie'
  | 'snow-rider'
  | 'nitro-car'
  | 'gta-5'
  | 'worldguessr'
  | 'granny'
  | 'minecraft'
  | 'eaglercraft'
  | 'roblox'
  | 'smash-karts'
  | 'krunker'
  | 'shell-shockers'
  | 'paper-io'
  | 'hole-io'
  | 'alchemy'
  | 'sandspiel'
  | 'custom';

export interface GameEntry {
  id: string;
  title: string;
  section?: Exclude<NavSection, 'Home'>;
  category: string;
  description: string;
  controls: string;
  iframeUrl: string;
  htmlContent?: string;
  sandbox?: string;
  externalLaunch?: boolean;
  accentColor: string;
  iconType?: GameIconType;
  thumbnailUrl?: string;
  year?: string;
  jsonPath?: string;
  isCustom?: boolean;
}

export interface BrowserTab {
  tabId: string;
  history: string[];
  historyIndex: number;
  reloadKey: number;
}
